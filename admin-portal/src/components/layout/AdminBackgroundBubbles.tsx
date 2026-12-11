const AMBIENT_BLOBS = [
  {
    className:
      '-top-32 -right-28 h-80 w-80 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/45 sm:h-[26rem] sm:w-[26rem]',
    anim: 'admin-bubble-a',
    delay: '0s',
  },
  {
    className:
      '-bottom-32 -left-28 h-72 w-72 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/55 sm:h-96 sm:w-96',
    anim: 'admin-bubble-b',
    delay: '-4s',
  },
  {
    className:
      'top-[38%] right-[6%] h-16 w-16 rounded-full bg-[#E9B68F]/20 sm:h-24 sm:w-24',
    anim: 'admin-bubble-a',
    delay: '-2s',
  },
];

export function AdminBackgroundBubbles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {AMBIENT_BLOBS.map((b, i) => (
        <div
          key={i}
          style={{ animationDelay: b.delay }}
          className={`absolute ${b.anim} ${b.className}`}
        />
      ))}
    </div>
  );
}
