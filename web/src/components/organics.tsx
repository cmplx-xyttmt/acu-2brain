"use client";

import { useEffect, useState } from "react";

/**
 * Verdant Glass organic background — leaves, a stone, and soft colour
 * blobs behind every screen, so the frosted panels have something to
 * blur (same treatment as the explainer site, tuned-calm values).
 *
 * Positions are randomized per load, but only after mount: the server
 * prerender must match the first client render (hydration), so we render
 * nothing until useEffect runs on the client.
 */

const GREENS = ["#2E8659", "#5B9E5A", "#9AC85A", "#4CA58C", "#20603E"];

interface Leaf {
  left: number;
  top: number;
  size: number;
  rotate: number;
  color: string;
  opacity: number;
  duration: number;
  delay: number;
}

export default function Organics() {
  const [leaves, setLeaves] = useState<Leaf[]>([]);

  useEffect(() => {
    setLeaves(
      Array.from({ length: 6 }, (_, i) => ({
        left: Math.random() * 96,
        top: Math.random() * 92,
        size: 18 + Math.random() * 38,
        rotate: Math.floor(Math.random() * 360),
        color: GREENS[i % GREENS.length],
        opacity: 0.1 + Math.random() * 0.18,
        duration: 14 + Math.random() * 14,
        delay: -Math.random() * 12,
      })),
    );
  }, []);

  return (
    <div aria-hidden className="organics">
      {/* soft colour blobs — what the glass actually blurs */}
      <span
        className="o-blob"
        style={{
          left: "4%",
          top: "12%",
          width: "34vw",
          height: "34vw",
          background: "radial-gradient(circle, rgba(154,200,90,.3), transparent 70%)",
        }}
      />
      <span
        className="o-blob"
        style={{
          left: "68%",
          top: "48%",
          width: "40vw",
          height: "40vw",
          background: "radial-gradient(circle, rgba(76,165,140,.26), transparent 70%)",
        }}
      />
      <span
        className="o-blob"
        style={{
          left: "18%",
          top: "70%",
          width: "30vw",
          height: "30vw",
          background: "radial-gradient(circle, rgba(242,177,94,.22), transparent 70%)",
        }}
      />
      {/* one stone */}
      <span className="o-stone" style={{ left: "90%", top: "68%", width: 60, height: 60 }} />
      {/* random leaves (client-only, see docstring) */}
      {leaves.map((l, i) => (
        <span
          key={i}
          className="o-leafwrap"
          style={{
            left: `${l.left}%`,
            top: `${l.top}%`,
            animationDuration: `${l.duration}s`,
            animationDelay: `${l.delay}s`,
          }}
        >
          <span
            className="o-leaf"
            style={{
              width: l.size,
              height: l.size,
              background: l.color,
              opacity: l.opacity,
              transform: `rotate(${l.rotate}deg)`,
            }}
          />
        </span>
      ))}
    </div>
  );
}
