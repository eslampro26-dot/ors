'use client';

import { useState } from 'react';

// A plain <img> that never renders wider than its own pixels. Once the file has
// loaded, the width is capped at its natural width and the picture is centred, so a
// small upload sits at its real size instead of being stretched soft.
export default function NaturalImage({ src, alt = '', style = {}, wrapStyle = {}, ...rest }) {
  const [natural, setNatural] = useState(0);
  return (
    <div style={{ display: 'flex', justifyContent: 'center', width: '100%', background: 'var(--bg-tertiary)', ...wrapStyle }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onLoad={(e) => setNatural(e.currentTarget.naturalWidth || 0)}
        style={{ ...style, width: '100%', maxWidth: natural ? `${natural}px` : undefined }}
        {...rest}
      />
    </div>
  );
}
