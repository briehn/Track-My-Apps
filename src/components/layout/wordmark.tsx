import Image from "next/image";

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-base font-extrabold tracking-tight min-[731px]:text-xl">
      <Image src="/folio/folio.svg" alt="" width={29} height={29} className="max-[730px]:size-6" priority />
      Track My Apps
    </span>
  );
}
