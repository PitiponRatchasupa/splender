import type {ButtonHTMLAttributes,ReactNode} from 'react';
import {GemToken} from './components';

const scroll='M5 35C20 34 24 20 43 21c14 0 21 17 12 21-5 3-10-2-7-6 4 8 10-2 3-7C38 20 35 46 9 45c28 4 40-5 52-15C77 16 94 15 114 27c9 6 18 8 31 8M15 36c18-2 16-11 20-20 4 11 14 8 19 3-6-2-9-8-8-14 12 4 19 6 19 15 1 6 9 4 13 0M66 27c15-2 16-13 27-17-4 11 2 15 12 14m-23 5c14 4 15 14 30 12';
export function Flourish({className=''}:{className?:string}){
  return <svg className={'flourish '+className} viewBox="0 0 300 50" aria-hidden="true" fill="none">
    <path d={scroll} stroke="currentColor" strokeWidth="2.2"/><path d={scroll} transform="translate(300 0) scale(-1 1)" stroke="currentColor" strokeWidth="2.2"/>
    <path d="M150 20l10 15-10 13-10-13z" fill="#702338" stroke="currentColor" strokeWidth="2"/>
  </svg>;
}
export function GameLogo({compact=false}:{compact?:boolean}){
  return <div className={'game-logo'+(compact?' compact':'')}>
    <Flourish/><span className="logo-ruby"><GemToken type="ruby" size={compact?'xs':'lg'}/></span>
    <h1>GEMPIRE</h1>{!compact&&<p>มหาเศรษฐีอัญมณี</p>}<Flourish className="lower-flourish"/>
  </div>;
}
export function GoldenCorners(){
  return <span className="golden-corners" aria-hidden="true">{[0,1,2,3].map(i=><svg key={i} viewBox="0 0 54 54">
    <path d="M2 51V19Q2 2 19 2h32M7 35V18Q7 7 18 7h17M5 22Q22 21 20 9Q31 7 31 15Q30 22 22 19Q31 22 29 28Q22 32 18 24Q14 38 7 37"
      fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M9 14l5-5 5 5-5 5z" fill="currentColor"/>
  </svg>)}</span>;
}
export function OrnatePanel({className='',children}:{className?:string;children:ReactNode}){
  return <section className={'ornate-panel '+className}><GoldenCorners/>{children}</section>;
}
export function IconButton({label,children,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{label:string}){
  return <button type="button" className="icon-button" aria-label={label} title={label} {...props}>{children}</button>;
}
export function PlayerStatus({online,ready}:{online:boolean;ready:boolean}){
  return <span className={'player-status '+(!online?'offline':ready?'ready':'waiting-status')}><i aria-hidden="true"/>{!online?'ออฟไลน์':ready?'พร้อม':'ยังไม่พร้อม'}</span>;
}
export function ConnectionStatus({online}:{online:boolean}){
  return <small className={'connection-status '+(online?'connected':'')}><i aria-hidden="true"/>{online?'เชื่อมต่อเซิร์ฟเวอร์แล้ว':'กำลังตรวจสอบการเชื่อมต่อ'}</small>;
}
