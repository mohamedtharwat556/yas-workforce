import json, base64, os, sys, urllib.request, urllib.error

# ينشر dist/ كـ Preview (مش production) على مشروع yas-workforce
tok = open('/home/sandbox/.vault/vercel-token-laptop-check-deploy-1085fb/password').read().strip()
src = sys.argv[1] if len(sys.argv) > 1 else '/tmp/yw-repo/dist'
target = sys.argv[2] if len(sys.argv) > 2 else 'preview'

files = []
for root, dirs, names in os.walk(src):
    for n in names:
        p = os.path.join(root, n)
        rel = os.path.relpath(p, src)
        files.append({"file": rel, "data": base64.b64encode(open(p, 'rb').read()).decode(), "encoding": "base64"})

body = {"name": "yas-workforce", "project": "prj_5VovSkSgtCPub2L0GI06gKvBPzmt", "files": files}
if target != 'preview':
    body["target"] = target
req = urllib.request.Request("https://api.vercel.com/v13/deployments", data=json.dumps(body).encode(),
                             headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
try:
    r = json.load(urllib.request.urlopen(req, timeout=180))
except urllib.error.HTTPError as e:
    print("ERR", e.code, e.read().decode()[:800]); sys.exit(1)
print(json.dumps({"id": r.get("id"), "url": r.get("url"), "readyState": r.get("readyState"),
                  "target": r.get("target"), "aliases": r.get("alias")}, ensure_ascii=False))
