import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const prompt = req.nextUrl.searchParams.get("prompt")?.trim();
  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  // 1. Primary: Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
  // 100% free tier (10,000 Neurons/day, no credit card required), 3-6s generation
  const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const cfToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (cfAccountId && cfToken) {
    try {
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt, num_steps: 4 }),
        }
      );

      if (cfRes.ok) {
        const contentType = cfRes.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = (await cfRes.json()) as { result?: { image?: string } };
          if (data.result?.image) {
            const bytes = Buffer.from(data.result.image, "base64");
            return new NextResponse(bytes, {
              status: 200,
              headers: {
                "Content-Type": "image/png",
                "Cache-Control": "public, max-age=3600",
              },
            });
          }
        } else {
          const buf = await cfRes.arrayBuffer();
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": contentType || "image/png",
              "Cache-Control": "public, max-age=3600",
            },
          });
        }
      }
    } catch {
      // Fall through to next provider
    }
  }

  // 2. Secondary: Pollinations with API Key (fast, no 45s limit)
  const pollKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (pollKey) {
    try {
      const url = `https://gen.pollinations.ai/image/${encodeURIComponent(
        prompt
      )}?model=flux&width=1024&height=1024&nologo=true`;
      const pRes = await fetch(url, {
        headers: { Authorization: `Bearer ${pollKey}` },
      });
      if (pRes.ok && pRes.headers.get("content-type")?.startsWith("image/")) {
        const buf = await pRes.arrayBuffer();
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": pRes.headers.get("content-type") || "image/jpeg",
            "Cache-Control": "public, max-age=3600",
          },
        });
      }
    } catch {
      // Fall through to free public fallback
    }
  }

  // 3. Free Public Fallback (Pollinations unauthenticated — never return the error placeholder image)
  try {
    const seed = Math.floor(Math.random() * 1_000_000);
    const publicUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      prompt
    )}?model=flux&width=1024&height=1024&nologo=true&seed=${seed}`;
    const pubRes = await fetch(publicUrl);

    if (pubRes.ok && pubRes.headers.get("content-type")?.startsWith("image/")) {
      const buf = await pubRes.arrayBuffer();
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": pubRes.headers.get("content-type") || "image/jpeg",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    return NextResponse.json(
      {
        error: "Image server is busy. Please retry in a few seconds.",
        code: "RATE_LIMIT",
      },
      { status: 429 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 }
    );
  }
}
