import {getStore} from '@netlify/blobs';
import {createRoomHandler} from '../lib/rooms.mjs';

export default async request=>{
  try {
    const store=getStore({name:'gempire-rooms-v1',consistency:'strong'});
    return await createRoomHandler(store)(request);
  }catch{
    return Response.json({error:'ไม่สามารถเชื่อมต่อที่เก็บข้อมูลห้องได้'},
      {status:503,headers:{'Cache-Control':'no-store'}});
  }
};
