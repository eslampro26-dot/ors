import AiChatWidget from '@/components/AiChatWidget';

// A static page for reviewing the assistant's look and tone without a key and
// without calling the model: it renders the real widget with a sample
// conversation. Never linked from the site and never indexed.
export const metadata = {
  title: 'Assistant preview',
  robots: { index: false, follow: false },
};

export default function ChatPreview() {
  return (
    <main style={{ minHeight: '100vh', background: '#0E0C08', color: '#F3EEE2', padding: '48px 24px' }}>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <p style={{ color: '#E7CE84', letterSpacing: '2px', fontSize: '12px', textTransform: 'uppercase' }}>
          ORLUXUS
        </p>
        <h1 style={{ fontSize: '30px', margin: '6px 0 10px' }}>Assistant preview</h1>
        <p style={{ color: 'rgba(243,238,226,0.66)', lineHeight: 1.7, maxWidth: '560px' }}>
          The panel below is the live widget with a sample conversation, so the look and the tone can be
          judged without the model. It stays small and docked in the corner; on a real visit it opens only
          when the visitor taps the round button.
        </p>
      </div>
      <AiChatWidget enabled={false} demo />
    </main>
  );
}
