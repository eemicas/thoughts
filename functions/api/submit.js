const ALLOWED_ORIGINS = ["https://truefallacies.com", "https://thoughts.pages.dev"];
const PREFIX = "window.DIARY_ENTRIES = ";

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };
}

export async function onRequestOptions(context) {
  return new Response(null, { status: 204, headers: corsHeaders(context.request) });
}

export async function onRequestPost(context) {
  const cors = corsHeaders(context.request);
  const reply = (body, status = 200) =>
    new Response(body, { status, headers: { ...cors, "Content-Type": "text/plain" } });

  const { DIARY_PASSWORD, GITHUB_TOKEN, GITHUB_REPO } = context.env;

  let data;
  try {
    data = await context.request.json();
  } catch {
    return reply("Invalid request", 400);
  }

  const { password, text } = data;

  if (!password || password !== DIARY_PASSWORD) {
    return reply("Wrong password", 401);
  }
  if (!text || !text.trim()) {
    return reply("The entry is empty", 400);
  }

  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/entries.js`;
  const headers = {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "diary-site"
  };

  const getRes = await fetch(url, { headers });
  if (!getRes.ok) {
    return reply("Could not read the entries file", 500);
  }
  const file = await getRes.json();

  // Decode the current file, strip the JavaScript wrapper, and parse the array
  const bytes = Uint8Array.from(atob(file.content), c => c.charCodeAt(0));
  const current = new TextDecoder().decode(bytes).trim();
  const entries = JSON.parse(current.slice(PREFIX.length).replace(/;\s*$/, ""));

  entries.push({ timestamp: new Date().toISOString(), text: text.trim() });

  // Write the updated array back as JavaScript
  const output = `${PREFIX}${JSON.stringify(entries, null, 2)};\n`;
  const newBytes = new TextEncoder().encode(output);
  let binary = "";
  newBytes.forEach(b => { binary += String.fromCharCode(b); });

  const putRes = await fetch(url, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "New diary entry",
      content: btoa(binary),
      sha: file.sha
    })
  });
  if (!putRes.ok) {
    return reply("Could not save the entry", 500);
  }

  return reply(JSON.stringify({ ok: true }));
}
