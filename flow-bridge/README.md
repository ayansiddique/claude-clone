# Claude Flow Bridge Worker

Lightweight (~50-80 MB RAM) Node.js worker for **Render Free**, **Koyeb**, **SnapDeploy**, or your **PC**.

## Deploy on Render (Free, No Card)
1. In Render Dashboard -> **+ New** -> **Web Service**.
2. Connect GitHub repo `ayansiddique/claude-clone`.
3. Set **Root Directory** to `flow-bridge`.
4. **Runtime:** Node (or Docker).
   - Build Command: `npm install`
   - Start Command: `npm start`
5. **Instance Type:** `Free ($0/month)`.
6. Add Environment Variables:
   - `WEBSITE_URL` = `https://claude-clone-liart.vercel.app`
   - `FLOW_WORKER_SECRET` = `claude-flow-secret` (match your Vercel env!)
7. Deploy! Then copy the `.onrender.com` URL and add it inside `/ax-console` -> **Flow Pool -> Add Render Worker**.
