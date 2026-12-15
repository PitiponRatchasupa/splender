import {useState} from 'react';
import {motion} from 'motion/react';
import {asset,cardAsset,gemNames,type GemType} from './assets';
import {resources,type Card,type Resource,type Stock,type Tier} from './game';
export const resourceNames:Record<Resource,string>={diamond:'เพชร',azure:'ไพลิน',jade:'มรกต',ruby:'ทับทิม',onyx:'โอนิกซ์',amber:'อำพัน',gold:'ทอง'};
export const resourceArts:Partial<Record<Resource,GemType>>={diamond:'diamond',jade:'emerald',ruby:'ruby',azure:'sapphire',amber:'amber',gold:'gold'};
export type GemTokenProps = {
  type:Resource|GemType;count?:number;size?:'xs'|'sm'|'md'|'lg'|'xl';selected?:boolean;disabled?:boolean;
  interactive?:boolean;onClick?:()=>void;label?:boolean;
};
export function GemToken({type,count,size='xs',selected=false,disabled=false,interactive=false,onClick,label=false}:GemTokenProps) {
  const gem=resourceArts[type as Resource] ?? (type in gemNames ? type as GemType : undefined);
  const name=resourceNames[type as Resource]??gemNames[type as GemType];
  const [failed,setFailed]=useState(false);
  const className='gem-token gem-'+size+(selected?' selected':'')+(count===0?' empty':'')+(count&&count>1?' stacked':'');
  const inner=<><span className="gem-image">{gem&&!failed?<img src={asset(`gems/${gem}`)} width="84" height="84" alt="" onError={()=>setFailed(true)}/>:<span className={'gem-fallback '+type}/>}</span>
    {label&&<span className="gem-label">{name}</span>}{count!==undefined&&<b className="gem-count">{count}</b>}</>;
  const title=name+(count!==undefined?' '+count:'');
  return interactive?<motion.button type="button" className={className} aria-label={title} aria-pressed={selected}
    disabled={disabled||count===0} onClick={onClick} whileHover={{y:-2}} whileTap={{scale:.96}}>{inner}</motion.button>
    :<span className={className} title={title} aria-label={title}>{inner}</span>;
}
export function Gems({stock,hideZero=false,label=false}:{stock:Stock;hideZero?:boolean;label?:boolean}) {
  const shown:Resource[]=stock.amber!==undefined?['jade','ruby','azure','amber','gold']:resources;
  return <span className="gem-list">{shown.filter(type=>!hideZero||Boolean(stock[type])).map(type=><GemToken key={type} type={type} count={stock[type]??0} label={label}/>)}</span>;
}
const names:Record<Tier,string[]>={1:['เหมืองเชิงเขา','โรงร่อนอัญมณี','เหมืองหุบเขา','โรงสกัดแร่','ตลาดเชิงผา'],
  2:['สำนักเจียระไน','หอช่างทอง','โรงงานเครื่องประดับ','ห้างอัญมณี','สมาคมช่างฝีมือ'],
  3:['คลังหลวง','ราชสำนักอัญมณี','สภาพ่อค้าหลวง','หอมหาสมบัติ','พระคลังมณี']};
export const cardName=(card:Card)=>names[card.tier][Number(card.id.split('-').at(-1))%5]??names[card.tier][0];
export function Ornament({className=''}:{className?:string}) {
  return <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden="true">
    <path d="M2 20V2h18M80 2h18v18M98 80v18H80M20 98H2V80M5 16V5h11m68 0h11v11m0 68v11H84m-68 0H5V84" stroke="currentColor" strokeWidth=".7"/>
    <path d="M3 9l6-6 6 6-6 6zm82 0 6-6 6 6-6 6zM3 91l6-6 6 6-6 6zm82 0 6-6 6 6-6 6z" stroke="currentColor" strokeWidth=".6"/>
  </svg>;
}
export function BusinessCard({card,affordable,reserved,onInspect}:{card:Card;affordable?:boolean;reserved?:boolean;onInspect:()=>void}) {
  return <motion.button layout="position" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} whileHover={{y:-3,rotate:-.5}}
    whileTap={{scale:.98}} type="button" className={'business-card tier-'+card.tier+(affordable?' affordable':'')} onClick={onInspect}
    data-card={card.id} aria-label={cardName(card)+' · '+card.points+' คะแนน · โบนัส '+resourceNames[card.color]+(affordable?' · ซื้อได้':'')}>
    <span className="card-header">
      <span className="prestige" title="คะแนนเกียรติยศ">{card.points}</span>
      <span className="bonus" title={'โบนัสถาวร '+resourceNames[card.color]}><GemToken type={card.color} size="sm"/></span>
    </span>
    <span className="card-title">
      <img className="card-art" onError={e=>{e.currentTarget.hidden=true;}} src={cardAsset(card.tier,card.id)} alt="" width="1536" height="1024"/>
      <strong>{cardName(card)}</strong>
      {affordable&&<span className="buy-badge">ซื้อได้</span>}
    </span>
    {reserved&&<span className="ribbon">จองแล้ว</span>}
    <span className="card-footer" title="ราคาเดิม"><Gems stock={card.cost} hideZero/></span>
  </motion.button>;
}
export function Deck({tier,count,onReserve}:{tier:Tier;count:number;onReserve?:()=>void}) {
  return <button type="button" className={'deck tier-'+tier} disabled={!onReserve} onClick={onReserve}
    aria-label={'จองจากกองระดับ '+tier+' · เหลือ '+count+' ใบ'}>
    <Ornament className="card-ornament"/>
    <svg className="crest" viewBox="0 0 60 60" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M30 2 58 30 30 58 2 30zM30 7 53 30 30 53 7 30zM14 24l8-9h16l8 9-16 21zM14 24h32M22 15l8 30 8-30"/>
    </svg>
    <strong>{['','I','II','III'][tier]}</strong><small>{count} ใบ</small><span className="deck-action">จองจากกอง</span>
  </button>;
}




