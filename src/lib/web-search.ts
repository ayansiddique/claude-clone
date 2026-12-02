import { WebSource } from "./types";

/**
 * Free web search via DuckDuckGo HTML endpoint (no API key required).
 * Returns top 5 cleaned search results.
 */
export async function searchWebFree(query: string, maxResults = 5): Promise<WebSource[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return [];
    }

    const html = await response.text();
    const results: WebSource[] = [];

    // Match DuckDuckGo result blocks
    const blockRegex =
      /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(html)) !== null && results.length < maxResults) {
      const rawHref = match[1];
      const title = stripHtml(match[2]);
      const snippet = stripHtml(match[3]);

      let cleanUrl = rawHref;
      const uddgMatch = rawHref.match(/[?&]uddg=([^&]+)/);
      if (uddgMatch) {
        cleanUrl = decodeURIComponent(uddgMatch[1]);
      }

      if (title && cleanUrl.startsWith("http")) {
        results.push({ title, url: cleanUrl, snippet });
      }
    }

    return results;
  } catch (err) {
    console.error("DuckDuckGo search error:", err);
    return [];
  }
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
