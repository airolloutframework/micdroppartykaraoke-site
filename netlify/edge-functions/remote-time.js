// MicDrop Party Karaoke: the shared clock for Sing Long Distance (/remote/). It answers with the time and
// nothing else, so friends' videos can run in step. It reads nothing about the visitor and stores nothing.
export default () =>
  new Response(String(Date.now()), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

export const config = { path: ["/remote/time", "/sing-lab/time"] };
