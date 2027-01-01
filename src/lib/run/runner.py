# Run a learner's Python MCP server in Pyodide by calling its ASGI app directly
import sys, types, json, io, contextlib, traceback
import anyio.to_thread

# Pyodide has no threads or fcntl: run sync handlers inline, stub the stdio-only module
sys.modules.setdefault("fcntl", types.ModuleType("fcntl"))
async def _inline(fn, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
    return fn(*args)
anyio.to_thread.run_sync = _inline

async def _call(app, headers, body):
    raw = json.dumps(body).encode()
    scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST", "scheme": "http",
             "path": "/mcp", "raw_path": b"/mcp", "query_string": b"", "root_path": "",
             "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
             "client": ("127.0.0.1", 1), "server": ("127.0.0.1", 80)}
    out, status = bytearray(), []
    async def receive():
        return {"type": "http.request", "body": raw, "more_body": False}
    async def send(m):
        if m["type"] == "http.response.start": status.append(m["status"])
        elif m["type"] == "http.response.body": out.extend(m.get("body", b""))
    await app(scope, receive, send)
    return {"status": status[0], "reply": json.loads(out) if out else None}

# A retry answers the keys this server asked for, with the recorded answers, and returns its requestState
def _retry(body, prev):
    r = (prev or {}).get("result") or {}
    if r.get("resultType") != "input_required" or "params" not in body: return body
    params = dict(body["params"])
    answers = list((params.get("inputResponses") or {}).values())
    keys = list((r.get("inputRequests") or {}).keys())
    if answers: params["inputResponses"] = {k: answers[min(i, len(answers) - 1)] for i, k in enumerate(keys)}
    if "requestState" in params or r.get("requestState"): params["requestState"] = r.get("requestState")
    return {**body, "params": params}

async def run(src, calls_json):
    log = io.StringIO()
    try:
        with contextlib.redirect_stdout(log), contextlib.redirect_stderr(log):
            scope = {}
            exec(src, scope)
            if "mcp" not in scope: raise NameError("Define the server as a variable named mcp")
            app = scope["mcp"].streamable_http_app(json_response=True)
            res = []
            async with app.router.lifespan_context(app):
                for c in json.loads(calls_json):
                    body = _retry(c["body"], res[-1]["reply"] if res else None)
                    h = {"host": "127.0.0.1:8000", "content-type": "application/json",
                         "accept": "application/json, text/event-stream", **c["headers"]}
                    res.append(await _call(app, h, body))
        return json.dumps({"calls": res, "log": log.getvalue()})
    except BaseException:
        return json.dumps({"error": traceback.format_exc(limit=-3), "log": log.getvalue()})
