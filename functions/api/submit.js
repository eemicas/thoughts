export async function onRequestPost(context) {
  const { DIARY_PASSWORD, GITHUB_TOKEN, GITHUB_REPO } = context.env;

  let data;
  try {
    data = await context.request.json();
  } catch {
    return new Response("Invalid request", { status: 400 });
  }

  const { password, text } = data;

  if (!password || password !== DIARY_PASSWORD) {
    return new Response("Wrong password", { status: 401 });
  }
  if (!text || !text.trim()) {
    return new Response("The entry is empty", { status: 400 });
  }

  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/entries.json`;
  const headers = {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "diary-site"
  };

  // Read the current entries file from GitHub
  const getRes = await fetch(url, { headers });
  if (!getRes.ok) {
    return new Response("Could not read the entries file", { status: 500 });
  }
  const file = await getRes.json();

  // GitHub stores file contents as base64 text, so decode it back to UTF-8
  const bytes = Uint8Array.from(atob(file.content), c => c.charCodeAt(0));
  const entries = JSON.parse(new TextDecoder().decode(bytes));

  // Add the new entry with a server-side timestamp
  entries.push({ timestamp: new Date().toISOString(), text: text.trim() });

  // Encode the updated list back to base64 and save it to GitHub
  const newBytes = new TextEncoder().encode(JSON.stringify(entries, null, 2));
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
    return new Response("Could not save the entry", { status: 500 });
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" }
  });
}
