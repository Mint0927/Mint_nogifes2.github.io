'use strict';
const SONGS=[['最後のTight Hug',212,81],['サヨナラの意味（向井葉月セレモニー）',213,81],['三番目の風',214,81],['渋谷ブルース',200,75]];
const TABLE={81:[930,898,868,836,806,774],75:[858,828,800,772,744,714]}, COST=875,CAP=99999,DAILY_HOURS=24,KEY='nogifes_simple_v96';
const defaults=()=>({period:225,song:0,eventSeconds:140,bonus:0,network:26,accuracy:[100,0,0,0,0,0],normalBG:0,eventBG:0,fullBG:false,rank:null});
const pt=b=>1150*(1+b/100)+288;
// Rank-LP: ユーザー提供の資料に準拠。999は例外。
function maxLP(rank){
 if(!Number.isInteger(rank)||rank<1||rank>999)return null;
 if(rank<=30)return rank+26;
 if(rank<=40)return 56+Math.floor((rank-30)/2);
 if(rank<=50)return 61+[43,45,48,50].filter(n=>n<=rank).length;
 if(rank<=100)return 65+3*Math.floor((rank-50)/10)+[3,7].filter(n=>n<=(rank-50)%10).length;
 if(rank<=150)return 80+Math.floor((rank-100)/5);
 if(rank===999)return 175;
 return 90+Math.floor((rank-150)/10);
}
// 画像の通常販売価格による理論上の見積もり。購入手順・組合せは表示しない。
const COOKIE_PRICES=[[120,5],[505,20],[1200,45],[3000,100]];
const DIAMOND_PRICES=[[8,160],[29,480],[63,1000],[132,2000],[270,3800],[456,5900],[835,10000]];
function priceAtLeast(amount,prices){
 if(!Number.isSafeInteger(amount)||amount<0)throw Error('必要数量が不正です。');
 const dp=new Float64Array(amount+1);
 for(let i=1;i<=amount;i++){
   let best=Infinity;
   for(const [quantity,cost] of prices)best=Math.min(best,dp[Math.max(0,i-quantity)]+cost);
   dp[i]=best;
 }
 return dp[amount];
}
function estimateCost(s,r){
 const lp=maxLP(s.rank);
 if(lp===null)return null;
 const totalLP=r.normal*SONGS[s.song][2],cookies=totalLP;
 const recoveryCount=Math.ceil(Math.max(0,totalLP-lp)/lp);
 const recoveryDiamonds=recoveryCount*5,cookieDiamonds=priceAtLeast(cookies,COOKIE_PRICES);
 const totalDiamonds=recoveryDiamonds+cookieDiamonds;
 return {lp,totalLP,cookies,recoveryCount,recoveryDiamonds,cookieDiamonds,totalDiamonds,yen:priceAtLeast(totalDiamonds,DIAMOND_PRICES)};
}

function timePlan(s){
 if(s.fullBG===true)return {manual:0,budget:s.period*3600,mBudget:0,nbBudget:null,ebBudget:null};
 const vals=[s.normalBG,s.eventBG];
 if(vals.some(v=>!Number.isFinite(v)||v<0||v>24))throw Error('各プレイ時間を0〜24時間の範囲で入力してください。');
 const manual=DAILY_HOURS-s.normalBG-s.eventBG;
 if(manual < -1e-9)throw Error('バクグラの合計は24時間以内にしてください。');
 const factor=s.period/24*3600,seconds=h=>Math.floor(h*factor+1e-7);
 const budget=seconds(DAILY_HOURS),nbBudget=seconds(s.normalBG),ebBudget=seconds(s.eventBG);
 return {manual:Math.max(0,manual),budget,nbBudget,ebBudget,mBudget:budget-nbBudget-ebBudget};
}
function validateSettings(s){
 const song=SONGS[s.song];
 if(!song||![9,33,57,81,105,129,153,177,201,225].includes(s.period)||!Number.isInteger(s.eventSeconds)||s.eventSeconds<1||s.eventSeconds>599||!Number.isInteger(s.bonus)||s.bonus<0||s.bonus>9999)throw Error('イベント期間・楽曲・特攻値を確認してください。');
 if(s.fullBG!==true&&![24,26,28].includes(s.network))throw Error('回線速度を確認してください。');
}
// 全バクグラ: 1つの全期間予算から、通常曲とイベント曲に必要時間を配分。
function calculateFullBG(s){
 const song=SONGS[s.song],gain=TABLE[song[2]][5],nbt=song[1]+15,ebt=s.eventSeconds+15;
 const budget=s.period*3600,bgPt=pt(s.bonus);
 let bn=0,be=0,earned=0,rawEarned=0,spent=0,inv=0,usedNB=0,usedEB=0,sets=0,partialRuns=0,bgSets=0;
 while(usedNB+usedEB<budget){
   const remaining=budget-usedNB-usedEB;
   let candidate=null;
   // 114回を優先。ただし上限を超える通常曲は実行せず、回数を減らしてイベント曲へ切り替える。
   for(let e=114;e>=1;e--){
     const n=Math.max(0,Math.ceil((e*COST-inv)/gain));
     const stock=inv+n*gain,normalTime=n*nbt,eventTime=e*ebt-15;
     if(stock<=CAP&&stock>=e*COST&&normalTime+eventTime<=remaining){
       candidate={e,n,stock,normalTime,eventTime};break;
     }
   }
   if(!candidate)break;
   const {e,n,stock,normalTime,eventTime}=candidate;
   bn+=n;be+=e;earned+=stock-inv;rawEarned+=n*gain;spent+=e*COST;inv=stock-e*COST;
   usedNB+=normalTime;usedEB+=eventTime;bgSets++;
   if(e===114)sets++;else partialRuns+=e;
 }
 return {normal:bn,event:be,mn:0,bn,me:0,be,earned,rawEarned,spent,rem:inv,lost:rawEarned-earned,points:be*bgPt,manualPt:pt(s.bonus+144),bgPt,usedNormal:usedNB,usedEvent:usedEB,usedManualNormal:0,usedManualEvent:0,budget,idle:budget-usedNB-usedEB,sets,partialRuns,bgSets,mBudget:0,nbBudget:null,ebBudget:null,usedM:0,usedNB,usedEB};
}
function calculate(s){
 validateSettings(s);
 if(s.fullBG===true)return calculateFullBG(s);
 const song=SONGS[s.song];
 const {mBudget,nbBudget,ebBudget,budget}=timePlan(s);
 if(mBudget>0&&(!Array.isArray(s.accuracy)||s.accuracy.length!==6||s.accuracy.some(x=>!Number.isInteger(x)||x<0||x>100)||s.accuracy.reduce((a,b)=>a+b,0)!==100))throw Error('プレイ画面の精度を合計100%にしてください。');
 const nt=song[1]+s.network,nbt=song[1]+15,et=s.eventSeconds+s.network+1,ebt=s.eventSeconds+15;
 const ebTime=e=>e?e*ebt-15:0;
 const manualPt=pt(s.bonus+144),bgPt=pt(s.bonus),table=TABLE[song[2]];
 const counts=Array(6).fill(0),gains=[];
 function gainAt(index){
   while(gains.length<=index){const turn=gains.length+1;let choice=-1,best=-Infinity;
     for(let j=0;j<6;j++){if(s.accuracy[j]<=0)continue;const diff=turn*s.accuracy[j]-counts[j]*100;if(diff>best){best=diff;choice=j;}}
     counts[choice]++;gains.push(table[choice]);}
   return gains[index];
 }
 let mn=0,bn=0,me=0,be=0,earned=0,rawEarned=0,spent=0,inv=0,usedM=0,usedNB=0,usedEB=0,sets=0,partialRuns=0,bgSets=0;
 // 期間全体の3つの時間枠を別々に維持。114回分を優先し、各セットでBGを先に割り当てる。
 while(usedM+usedNB+usedEB<budget){
   const rm=mBudget-usedM,rnb=nbBudget-usedNB,reb=ebBudget-usedEB,nbMax=Math.floor(rnb/nbt),ebMax=Math.floor((reb+15)/ebt);
   let c=null;
   for(let e=114;e>=1&&!c;e--){
     for(let b=Math.min(e,ebMax);b>=0;b--){
       const manualE=e-b,evM=manualE*et,evB=ebTime(b);
       if(evM>rm||evB>reb)continue;
       let stock=inv,normalB=0,normalM=0,raw=0;
       while(stock<e*COST&&normalB<nbMax){
         const g=table[5];
         if(stock+g>CAP)break;
         raw+=g;stock+=g;normalB++;
       }
       const maxM=Math.floor((rm-evM)/nt);
       while(stock<e*COST&&normalM<maxM){
         const g=gainAt(mn+normalM);
         if(stock+g>CAP)break;
         raw+=g;stock+=g;normalM++;
       }
       if(stock>=e*COST){c={e,b,manualE,normalB,normalM,raw,stock,evM,evB};break;}
     }
   }
   if(!c)break;
   earned+=c.stock-inv;rawEarned+=c.raw;spent+=c.e*COST;inv=c.stock-c.e*COST;
   mn+=c.normalM;bn+=c.normalB;me+=c.manualE;be+=c.b;
   usedM+=c.normalM*nt+c.evM;usedNB+=c.normalB*nbt;usedEB+=c.evB;
   if(c.e===114)sets++;else partialRuns+=c.e;
   if(c.b>0)bgSets++;
 }
 const usedNormal=mn*nt+usedNB,usedEvent=me*et+usedEB;
 return {normal:mn+bn,event:me+be,mn,bn,me,be,earned,rawEarned,spent,rem:inv,lost:rawEarned-earned,points:me*manualPt+be*bgPt,manualPt,bgPt,usedNormal,usedEvent,usedManualNormal:mn*nt,usedManualEvent:me*et,budget,idle:budget-usedNormal-usedEvent,sets,partialRuns,bgSets,mBudget,nbBudget,ebBudget,usedM,usedNB,usedEB};
}
if(typeof module!=='undefined')module.exports={calculate,defaults,timePlan,maxLP,estimateCost,priceAtLeast};
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),fmt=n=>Math.round(n).toLocaleString('ja-JP'),time=s=>Math.floor(s/3600)+'時間'+Math.floor(s%3600/60)+'分'+s%60+'秒';
 let state=defaults(),setup=false,storageOK=true;
 try{
   const saved=JSON.parse(localStorage.getItem(KEY)||'null');
   if(saved){state={...state,...saved};setup=saved.initialized!==false;}
   else{
     const old=JSON.parse(localStorage.getItem('nogifes_simple_v94')||localStorage.getItem('nogifes_simple_v93')||localStorage.getItem('nogifes_simple_v92')||localStorage.getItem('nogifes_simple_v91')||localStorage.getItem('nogifes_simple_v90')||localStorage.getItem('nogifes_simple_v87')||localStorage.getItem('nogifes_simple_v86')||'null');
     if(old){
       const normalBG=old.normalBG??0,eventBG=old.eventBG??0;
       state={...state,period:old.period,song:old.song,eventSeconds:old.eventSeconds,bonus:old.bonus,network:old.network,accuracy:old.accuracy,normalBG,eventBG,fullBG:old.fullBG===true,initialized:old.initialized!==false};
       setup=state.initialized;
     }
   }
 }catch{}
 function save(){try{localStorage.setItem(KEY,JSON.stringify(state));storageOK=true;}catch{storageOK=false;}$('saveNote').textContent=storageOK?'設定はこの端末に保存されます。':'設定を保存できませんでした。';return storageOK;}
 let page='play',previous='play';
 function show(next){if(next==='settings'&&page!=='settings')previous=page;page=next;for(const name of ['play','result','settings'])$(name).hidden=name!==next;document.querySelectorAll('[data-page]').forEach(b=>{const active=b.dataset.page===next;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});$('settingsButton').setAttribute('aria-expanded',String(next==='settings'));if(next==='result')renderResult();window.scrollTo(0,0);}
 function fill(){$('rank').value=state.rank??'';for(const k of ['period','song','bonus','network','normalBG','eventBG'])$(k).value=state[k];$('eventMin').value=state.eventSeconds>0?Math.floor(state.eventSeconds/60):'';$('eventSec').value=state.eventSeconds>0?state.eventSeconds%60:'';state.accuracy.forEach((v,i)=>$('acc'+i).value=v);$('fullBG').checked=state.fullBG===true;refresh();}
 function refresh(){
   const lp=maxLP(state.rank);
   $('rankLP').textContent=lp===null?'—':fmt(lp)+' LP';
   $('rankError').textContent=state.rank!==null&&lp===null?'ランクは1〜999の整数を入力してください。':'';

   let plan=null,error='';
   try{plan=timePlan(state);}catch(e){error=e.message;}
   $('manualLeft').textContent=plan?Number(plan.manual.toFixed(4))+'時間':'—';
   $('sum').textContent=plan?time(plan.budget):'—';
   $('playError').textContent=error;
   $('calculate').disabled=!plan;
   const full=state.fullBG===true;
   $('timeArea').hidden=full;
   $('accuracyArea').hidden=full;
   $('fullBGNote').hidden=!full;
   $('advanced').hidden=full;
   $('accuracyHint').textContent=plan?.manual===0?'手打ち0時間のため精度は計算対象外':'';
   const accuracyTotal=state.accuracy.reduce((a,b)=>a+b,0);$('accuracySum').textContent='合計 '+accuracyTotal+'%';$('accuracySum').style.color=accuracyTotal===100?'':'#a32a43';
   $('summary').textContent=state.period+'時間 · '+(SONGS[state.song]?.[0]||'未設定')+' · '+Math.floor(state.eventSeconds/60)+'分'+state.eventSeconds%60+'秒 · 特攻 '+state.bonus+'%';
 }
 function renderResult(){try{
   const r=calculate(state);
   $('error').textContent='';$('resultContent').hidden=false;
   const full=state.fullBG===true;
   $('resultMode').hidden=!full;
   document.querySelectorAll('.manual-result').forEach(el=>el.hidden=full);
   $('unitPtLabel').textContent=full?'イベント曲1回のpt（バクグラ）':'イベント曲1回のpt（手打ち／バクグラ）';
   $('normalBGLabel').textContent=full?'通常曲バクグラ時間（自動配分）':'通常曲バクグラ（実行／設定）';
   $('eventBGLabel').textContent=full?'イベント曲バクグラ時間（自動配分）':'イベント曲バクグラ（実行／設定）';
   $('total').textContent=fmt(r.points);$('avg').textContent=fmt(r.points*24/state.period)+' pt';
   const values={normal:fmt(r.normal)+'回',event:fmt(r.event)+'回',rem:fmt(r.rem)+'個',earned:fmt(r.earned)+'個',spent:fmt(r.spent)+'個',lost:fmt(r.lost)+'個',sets:fmt(Math.floor(r.event/114))+'セット ＋ '+fmt(r.event%114)+'回',unitPt:full?fmt(r.bgPt)+' pt':fmt(r.manualPt)+' ／ '+fmt(r.bgPt)+' pt',normalTime:time(r.usedNormal),eventTime:time(r.usedEvent),idle:time(r.idle),manualRuns:r.mn+'／'+r.me+'回',bgRuns:r.bn+'／'+r.be+'回',manualNormalTime:time(r.usedManualNormal),manualEventTime:time(r.usedManualEvent),manualTime:time(r.usedM)+' / '+time(r.mBudget),normalBGTime:full?time(r.usedNB):time(r.usedNB)+' / '+time(r.nbBudget),eventBGTime:full?time(r.usedEB):time(r.usedEB)+' / '+time(r.ebBudget)};
   for(const [k,v] of Object.entries(values))$(k+'Out').textContent=v;
   const cost=estimateCost(state,r);
   $('costMissing').hidden=cost!==null;
   $('costContent').hidden=cost===null;
   if(cost){
     $('estimatedYen').textContent=fmt(cost.yen)+'円';
     const costValues={costRank:fmt(state.rank),costLP:fmt(cost.lp)+' LP',totalLP:fmt(cost.totalLP)+' LP',recoveryCount:fmt(cost.recoveryCount)+'回',recoveryDiamonds:fmt(cost.recoveryDiamonds)+'個',cookies:fmt(cost.cookies)+'個',cookieDiamonds:fmt(cost.cookieDiamonds)+'個',totalDiamonds:fmt(cost.totalDiamonds)+'個'};
     for(const [k,v] of Object.entries(costValues))$(k+'Out').textContent=v;
   }
 }catch(e){$('resultContent').hidden=true;$('error').textContent=e.message;}}
 $('rank').addEventListener('input',e=>{state.rank=e.target.value===''?null:Number(e.target.value);save();refresh();});
 $('fullBG').addEventListener('change',e=>{state.fullBG=e.target.checked;save();refresh();});
 for(const k of ['period','song','bonus','network','normalBG','eventBG'])$(k).addEventListener(['normalBG','eventBG'].includes(k)?'input':'change',e=>{state[k]=e.target.value===''?NaN:Number(e.target.value);save();refresh();});
 for(const k of ['eventMin','eventSec'])$(k).addEventListener('change',()=>{const m=Number($('eventMin').value),sec=Number($('eventSec').value);state.eventSeconds=Number.isInteger(m)&&m>=0&&m<=9&&Number.isInteger(sec)&&sec>=0&&sec<=59&&$('eventMin').value!==''&&$('eventSec').value!==''?m*60+sec:NaN;save();refresh();});
 for(let i=0;i<6;i++)$('acc'+i).addEventListener('change',e=>{state.accuracy[i]=Number(e.target.value);save();refresh();});
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page));
 $('settingsButton').onclick=()=>show(page==='settings'?previous:'settings');
 $('settingsDone').onclick=()=>{try{validateSettings(state);if(state.rank!==null&&maxLP(state.rank)===null)throw Error('ランクは1〜999の整数を入力してください。');$('settingsError').textContent='';state.initialized=true;save();show(previous);}catch(e){$('settingsError').textContent=e.message;}};
 $('calculate').onclick=()=>{save();show('result');};
 $('endEvent').onclick=()=>{
   if(!confirm('イベントを終了しますか？現在のイベント設定と入力内容を初期化します。'))return;
   const before=state;
   state={...defaults(),song:-1,eventSeconds:0,bonus:null,normalBG:0,eventBG:0,initialized:false};
   if(!save()){state=before;$('settingsError').textContent='保存データを初期化できませんでした。';return;}
   previous='play';$('settingsError').textContent='';$('error').textContent='';$('resultContent').hidden=true;
   for(const d of document.querySelectorAll('#result details'))d.open=false;
   fill();show('settings');
 };
 fill();if(!setup)show('settings');else show('play');
}
