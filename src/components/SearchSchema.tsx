'use client';
import { useServerInsertedHTML } from 'next/navigation';
import { useEffect, useRef } from 'react';

const id = 'egaile-schema';
export function SearchSchema({ json }: { json: string }) {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script id={id} type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
  });
  // App Router transitions reuse the head. Replace the previous route's graph.
  useEffect(() => {
    const node = document.getElementById(id) || document.createElement('script');
    node.id = id;
    node.setAttribute('type', 'application/ld+json');
    node.textContent = json;
    if (!node.isConnected) document.head.appendChild(node);
    return () => node.remove();
  }, [json]);
  return null;
}
