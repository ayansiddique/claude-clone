from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import yt_dlp

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class DownloadReq(BaseModel):
    url: str
    downloadMode: str = "auto"


@app.get("/")
def health():
    return {"status": "ok"}


@app.post("/")
def extract(req: DownloadReq):
    fmt = (
        "bestaudio/best"
        if req.downloadMode == "audio"
        else "best[ext=mp4]/best"
    )
    try:
        with yt_dlp.YoutubeDL(
            {"format": fmt, "quiet": True, "no_warnings": True}
        ) as ydl:
            info = ydl.extract_info(req.url, download=False)
            media_url = info.get("url")
            if not media_url:
                raise HTTPException(
                    status_code=404, detail="No downloadable stream found"
                )
            ext = (
                "mp3"
                if req.downloadMode == "audio"
                else (info.get("ext") or "mp4")
            )
            title = (info.get("title") or "video")[:40]
            return {
                "status": "redirect",
                "url": media_url,
                "filename": f"{title}.{ext}",
            }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
