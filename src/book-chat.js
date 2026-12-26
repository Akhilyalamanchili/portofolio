export function createBookChat() {
  const history = [];
  return async function ask(question) {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history }), signal: AbortSignal.timeout(60000),
    });
    const reply = await response.json();
    if (!response.ok) return { error: reply.error || 'Chat is temporarily unavailable.' };
    history.push({ question, answer: reply.answer.slice(0, 2000) });
    if (history.length > 6) history.shift();
    return reply;
  };
}
