import { useState } from 'react';

type Props = { src?: string | null; name: string; size?: number; kind?: 'player' | 'team' | 'league' };

function safeSource(src?: string | null) {
  if (!src) return undefined;
  try {
    const url = new URL(src);
    if (url.protocol === 'https:' && ['a.espncdn.com','a1.espncdn.com','img.a.transfermarkt.technology','raw.githubusercontent.com'].includes(url.hostname)) return url.href;
  } catch { /* unsupported source */ }
  return undefined;
}

export function SportsImage({src,name,size=48,kind='player'}:Props) {
  const url = safeSource(src);
  const [failed,setFailed] = useState<string>();
  const initials = name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase() || '?';
  return <span role="img" aria-label={name} className={'relative shrink-0 overflow-hidden bg-neutral-800 grid place-items-center '+(kind==='player'?'rounded-full':'rounded-lg')} style={{width:size,height:size}}>
    <span aria-hidden="true" className="text-xs font-semibold">{initials}</span>
    {url && failed!==url && <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={'absolute inset-0 w-full h-full '+(kind==='player'?'object-cover':'object-contain')} onError={()=>setFailed(url)}/>}
  </span>;
}
