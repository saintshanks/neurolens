export function Ambient() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="animate-drift-a absolute -left-[18%] -top-[30%] size-[62vw] min-w-[520px] rounded-full bg-[radial-gradient(circle,rgba(225,124,75,0.16),transparent_62%)] blur-[90px]" />
      <div className="animate-drift-b absolute -right-[14%] top-[16%] size-[48vw] min-w-[420px] rounded-full bg-[radial-gradient(circle,rgba(127,155,166,0.12),transparent_62%)] blur-[100px]" />
      <div className="animate-drift-a absolute bottom-[-32%] left-[28%] size-[42vw] min-w-[360px] rounded-full bg-[radial-gradient(circle,rgba(225,124,75,0.07),transparent_66%)] blur-[110px] [animation-direction:reverse]" />
      <div className="grid-field absolute inset-0 opacity-[0.22] [mask-image:radial-gradient(85%_70%_at_50%_0%,black,transparent_78%)]" />
      <div className="noise absolute inset-0 opacity-[0.035]" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,transparent_55%,rgba(8,10,11,0.55))]" />
    </div>
  )
}
