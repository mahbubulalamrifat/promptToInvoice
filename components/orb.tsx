import {cn} from '@/lib/utils';
export function Orb({small=false,fast=false}:{small?:boolean;fast?:boolean}){
 return <span className={cn('relative inline-block shrink-0',small?'size-5':'size-24')} aria-hidden="true">
   <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500/20 motion-reduce:animate-none" />
   <span className={cn('absolute inset-[8%] bg-indigo-600 dark:bg-indigo-400',fast?'orb-fast':'orb')}/>
 </span>;
}
