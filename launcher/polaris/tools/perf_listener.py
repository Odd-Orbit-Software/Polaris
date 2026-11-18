"""One-shot HTTP listener: saves the first POST body to a file, then exits (timeout 10 min)."""
import http.server
import sys
import threading

OUT = sys.argv[1]


class Handler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(min(length, 1_000_000))
        with open(OUT, "wb") as f:
            f.write(body)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        threading.Thread(target=self.server.shutdown, daemon=True).start()

    def log_message(self, *args):
        pass


server = http.server.HTTPServer(("0.0.0.0", 8765), Handler)
_t = threading.Timer(600, server.shutdown); _t.daemon = True; _t.start()
server.serve_forever()
print("done")
