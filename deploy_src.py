import json, base64, os, sys, urllib.request, urllib.error
tok = open('/home/sandbox/.vault/vercel-token-laptop-check-deploy-1085fb/password').read().strip()
root = '/downloads/yas-wf'
target = sys.argv[1] if len(sys.argv) > 1 else 'production'
SKIP = {'node_modules', 'dist', '.git', '.vercel'}
TEXT = {'.js', '.jsx', '.json', '.html', '.css', '.md', '.svg', '.txt', '.yml', '.yaml', '.sql', '.toml'}
files = []
for base, dirs, names in os.walk(root):
    dirs[:] = [d for d in dirs if d not in SKIP]
    for n in names:
        if n == '.env' or n.endswith('.pyc'):
            continue
        p = os.path.join(base, n)
        rel = os.path.relpath(p, root)
        ext = os.path.splitext(n)[1].lower()
        raw = open(p, 'rb').read()
        if ext in TEXT:
            files.append({"file": rel, "data": raw.decode('utf-8'), "encoding": "utf-8"})
        else:
            files.append({"file": rel, "data": base64.b64encode(raw).decode(), "encoding": "base64"})
body = {"name": "yas-workforce", "project": "prj_5VovSkSgtCPub2L0GI06gKvBPzmt", "files": files}
if target != 'preview':
    body["target"] = target
req = urllib.request.Request("https://api.vercel.com/v13/deployments", data=json.dumps(body).encode(),
                             headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
try:
    r = json.load(urllib.request.urlopen(req, timeout=240))
except urllib.error.HTTPError as e:
    print("ERR", e.code, e.read().decode()[:800]); sys.exit(1)
print(json.dumps({"id": r.get("id"), "url": r.get("url"), "readyState": r.get("readyState"), "target": r.get("target")}))
open('/tmp/dep7', 'w').write(r.get('id') or '')
