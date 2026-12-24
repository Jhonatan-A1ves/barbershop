import {
  emblem,
  emblemHead,
  emblemParts,
  emblemPose,
  FLOOR,
  floorPath,
  frameOpacity,
  itemArt,
  partAngle,
  restPose,
  shop,
  type EmblemPose,
} from '@barbershop/shared';
import { useEffect, useRef } from 'react';

const files = import.meta.glob<string>('../../../packages/shared/assets/emblem/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const image = (name: string) => files[`../../../packages/shared/assets/emblem/${name}.webp`];
const frames = Array.from({ length: emblem.frames }, (_, i) => image(String(i).padStart(2, '0')));
const transform = (p: (typeof emblemParts)[number], pose: EmblemPose, shadow: boolean) =>
  `translate(${p.at[0] + (emblem.rest - pose.turn) * 0.9 + (shadow ? 9 : 0)} ${p.at[1] + (shadow ? 22 : 0)}) rotate(${partAngle(p.key, pose)}) scale(${p.mirror ? -1 : 1} 1)`;

const items = import.meta.glob<string>('../../../packages/shared/assets/items/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
/** Ilustração 3D do serviço ou produto. */
export const itemImage = (name: string, kind?: string) =>
  items[`../../../packages/shared/assets/items/${itemArt(name, kind)}.webp`];

/** Símbolo da Corte Fino: o rosto do emblema, para uso pequeno. */
export const Mark = ({ className }: { className?: string }) => (
  <img src="/icon.png" alt="" className={`rounded-full ${className ?? ''}`} />
);

/** Rosto e faixa com o nome, para o topo do menu. */
export const Badge3D = ({ className, name }: { className?: string; name: string }) => (
  <img src={frames[emblem.rest]} alt={name} className={className} />
);

/** Navalha 3D aberta, usada como ilustração. Abre ao entrar na tela. */
export function Razor({ className }: { className?: string }) {
  const parts = emblemParts.slice(0, 2);
  return (
    <svg viewBox="-20 90 330 390" className={className} aria-hidden>
      {[true, false].map((shadow) =>
        parts.map((p) => {
          const pad = shadow ? p.pad : 0;
          const [x, y] = [p.at[0] + (shadow ? 9 : 0), p.at[1] + (shadow ? 22 : 0)];
          return (
            <g key={p.key + shadow} transform={`translate(${x} ${y}) rotate(${p.image === 'blade' ? 32 : 14})`}>
              <g className={p.image === 'blade' ? 'razor-open' : undefined}>
                <image
                  href={image(shadow ? `${p.image}-shadow` : p.image)}
                  x={-p.pivot[0] - pad}
                  y={-p.pivot[1] - pad}
                  width={p.width + pad * 2}
                  height={p.height + pad * 2}
                  preserveAspectRatio="none"
                />
              </g>
            </g>
          );
        }),
      )}
    </svg>
  );
}

/** A barbearia da tela de entrada: azulejo, emblema e piso xadrez. */
export function ShopScene({ className }: { className?: string }) {
  const [w, h] = [760, 900];
  const wall = h - FLOOR * 2;
  const k = 1.3;
  const heads = useRef<(SVGImageElement | null)[]>([]);
  const parts = useRef<Record<string, SVGGElement | null>>({});
  // As peças se movem sozinhas e acompanham o mouse; tudo parado com movimento reduzido.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let [push, target] = [0, 0];
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      push += (target - push) * 0.07;
      const p = emblemPose(Math.max(0, now - start));
      const pose = {
        turn: p.turn + push,
        left: p.left + Math.max(0, -push) * 3,
        right: p.right + Math.max(0, push) * 3,
        snip: p.snip + Math.abs(push) * 0.8,
      };
      heads.current.forEach((el, i) => el?.setAttribute('opacity', String(frameOpacity(i, pose.turn))));
      for (const part of emblemParts)
        for (const shadow of [true, false])
          parts.current[part.key + shadow]?.setAttribute('transform', transform(part, pose, shadow));
      frame = requestAnimationFrame(step);
    });
    const move = (e: PointerEvent) => {
      target = (e.clientX / innerWidth - 0.5) * 12;
    };
    addEventListener('pointermove', move);
    return () => (removeEventListener('pointermove', move), cancelAnimationFrame(frame));
  }, []);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs>
        <linearGradient id="wall" x2="1" y2="1">
          <stop stopColor={shop.mint} />
          <stop offset="1" stopColor={shop.mintDeep} />
        </linearGradient>
        <pattern id="tiles" width="72" height="44" patternUnits="userSpaceOnUse">
          <path d="M0 0H72M0 0V22M36 22V44M0 22H72" stroke={shop.grout} strokeWidth="2.5" opacity=".65" />
        </pattern>
      </defs>
      <path d={`M0 0H${w}V${wall}H0Z`} fill="url(#wall)" />
      <path d={`M0 0H${w}V${wall}H0Z`} fill="url(#tiles)" />
      <path d={`M0 ${wall}H${w}V${h}H0Z`} fill="#FFFFFF" />
      <path d={floorPath(w / 2, 0)} transform={`translate(0 ${wall}) scale(2)`} fill={shop.ink} />
      <g transform={`translate(${(w - emblem.width * k) / 2} ${(wall - emblem.height * k) / 2}) scale(${k})`}>
        {[true, false].map((shadow) =>
          emblemParts.map((p) => {
            const pad = shadow ? p.pad : 0;
            return (
              <g
                key={p.key + shadow}
                ref={(el) => void (parts.current[p.key + shadow] = el)}
                transform={transform(p, restPose, shadow)}
              >
                <image
                  href={image(shadow ? `${p.image}-shadow` : p.image)}
                  x={-p.pivot[0] - pad}
                  y={-p.pivot[1] - pad}
                  width={p.width + pad * 2}
                  height={p.height + pad * 2}
                  preserveAspectRatio="none"
                />
              </g>
            );
          }),
        )}
        {frames.map((href, i) => (
          <image
            key={href}
            ref={(el) => void (heads.current[i] = el)}
            href={href}
            {...emblemHead}
            opacity={frameOpacity(i, emblem.rest)}
          />
        ))}
      </g>
    </svg>
  );
}
