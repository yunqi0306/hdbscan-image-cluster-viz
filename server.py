"""HDBSCAN 六步可视化的本地服务。

刻意只用标准库 http.server：不引入 Flask 等新依赖，装好 numpy/sklearn/hdbscan
就能跑，现场演示时不需要联网、不需要构建、不需要 pip install。

启动：
    python server.py                # 默认 http://127.0.0.1:8765 并自动打开浏览器
    python server.py --port 9000 --no-browser
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import os
import threading
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from hdbscan_viz import viz
from hdbscan_viz.paths import REDUCED

ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'web'
# 一次只跑一个 HDBSCAN：多线程同时 fit 只会互相抢 CPU，还把内存翻倍
RUN_LOCK = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    server_version = 'HDBSCAN-Viz/1.0'

    # ------------------------------------------------------------ 工具
    def _send(self, status, body, content_type='application/json; charset=utf-8', cache='no-store'):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', cache)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        self._send(status, body)

    def _error(self, status, message):
        self._json({'error': message}, status)

    def log_message(self, fmt, *args):
        if self.path.startswith('/api/run'):
            super().log_message(fmt, *args)

    # ------------------------------------------------------------ GET
    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        try:
            if path in ('/', '/index.html'):
                return self._serve_file(WEB / 'index.html')
            if path.startswith('/web/'):
                target = (WEB / path[len('/web/'):]).resolve()
                if WEB.resolve() not in target.parents:
                    return self._error(403, '路径不允许')
                return self._serve_file(target)
            if path == '/api/examples':
                return self._json({'examples': viz.list_examples()})
            if path.startswith('/api/thumb/'):
                return self._serve_thumb(path)
            if path.startswith('/npz/'):
                return self._serve_npz(path)
            return self._error(404, f'未知路径 {path}')
        except BrokenPipeError:
            pass
        except Exception as exc:  # 现场演示：错误要显示在页面上，不能只进终端
            traceback.print_exc()
            self._error(500, f'{type(exc).__name__}: {exc}')

    def _serve_file(self, target: Path):
        if not target.is_file():
            return self._error(404, f'文件不存在：{target.name}')
        mime = mimetypes.guess_type(str(target))[0] or 'application/octet-stream'
        if mime.startswith('text/') or mime in ('application/javascript', 'application/json'):
            mime += '; charset=utf-8'
        self._send(200, target.read_bytes(), mime)

    def _serve_thumb(self, path: str):
        _, _, _, example_id, index = path.split('/', 4)
        try:
            thumb = viz._example_dir(example_id) / 'thumbnails' / f'{int(index)}.jpg'
        except ValueError:
            return self._error(400, '索引不是整数')
        if not thumb.is_file():
            return self._error(404, '缩略图不存在')
        self._send(200, thumb.read_bytes(), 'image/jpeg', cache='max-age=3600')

    def _serve_npz(self, path: str):
        """直接把 data/reduced/<id>/*.npz 交给浏览器（只读，仅限 .npz）。

        网页本身用 /api/run 的 JSON，这条路由是给"想看原始数组"的场景：
        浏览器地址栏 /npz/<示例ID>/features.npz 即可下载。
        """
        parts = path.split('/', 3)
        if len(parts) != 4:
            return self._error(404, 'npz 路径应为 /npz/<示例ID>/<文件名>.npz')
        _, _, example_id, name = parts
        if not name.endswith('.npz'):
            return self._error(403, '这里只提供 .npz 文件')
        target = (REDUCED / example_id / name).resolve()
        if REDUCED.resolve() not in target.parents:
            return self._error(403, '路径不允许')
        if not target.is_file():
            return self._error(404, f'npz 不存在：{name}')
        self._send(200, target.read_bytes(), 'application/octet-stream', cache='max-age=3600')

    # ------------------------------------------------------------ POST
    def do_POST(self):
        path = unquote(urlparse(self.path).path)
        length = int(self.headers.get('Content-Length') or 0)
        try:
            body = json.loads(self.rfile.read(length) or b'{}')
        except json.JSONDecodeError:
            return self._error(400, '请求体不是合法 JSON')
        try:
            if path == '/api/run':
                return self._handle_run(body)
            if path == '/api/embed':
                return self._handle_embed(body)
            return self._error(404, f'未知路径 {path}')
        except ValueError as exc:
            return self._error(400, str(exc))
        except BrokenPipeError:
            pass
        except Exception as exc:
            traceback.print_exc()
            self._error(500, f'{type(exc).__name__}: {exc}')

    def _handle_run(self, body):
        example_id = body.get('example_id')
        if not example_id:
            return self._error(400, '缺少 example_id')
        min_cluster_size = int(body.get('min_cluster_size', 10))
        min_samples = int(body.get('min_samples', 5))
        with RUN_LOCK:
            payload = viz.analyze(example_id, min_cluster_size, min_samples)
        self._json(payload)

    def _handle_embed(self, body):
        example_id = body.get('example_id')
        if not example_id:
            return self._error(400, '缺少 example_id')
        with RUN_LOCK:
            _, computed = viz.ensure_embeddings(example_id, force=bool(body.get('force')))
        self._json({'example_id': example_id, 'computed': computed})


def main():
    # 云端发布时平台会注入 PORT 并要求监听 0.0.0.0；本地双击运行时仍用 8765 只听本机
    in_cloud = bool(os.environ.get('PORT'))
    parser = argparse.ArgumentParser(description='HDBSCAN 六步可视化服务')
    parser.add_argument('--port', type=int, default=int(os.environ.get('PORT') or 8765))
    parser.add_argument('--host', default='0.0.0.0' if in_cloud else '127.0.0.1')
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()

    # 仓库不带数据：克隆下来直接启动时，先补一份合成示例，保证下拉框里有一项可看。
    # 只在「一个示例都没有」时生成，不影响本地已有的真实示例。
    try:
        from hdbscan_viz.demo import ensure_demo
        made = ensure_demo()
        if made:
            print(f'未发现任何示例，已生成合成示例 {made}（50 点，无需下载数据集）')
    except Exception as exc:
        print(f'合成示例生成失败：{type(exc).__name__}: {exc}')
        print('可以手动跑 python scripts/make_demo.py 重试。')

    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    url = f'http://{args.host}:{args.port}'
    print(f'HDBSCAN 可视化已启动：{url}')
    print(f'可用示例 {len(viz.list_examples())} 个，按 Ctrl+C 停止。')
    if not args.no_browser and not in_cloud:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\n已停止。')
    finally:
        httpd.server_close()


if __name__ == '__main__':
    main()
