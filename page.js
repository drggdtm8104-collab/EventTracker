window.ETpage=function(document,history,addEventListener){
(function(){
var box=document.querySelector('.swipe');if(!box)return;
// アーティストの絞り込み: 選んだあとも開いたままにし、外を押したら閉じる
var pk=document.querySelector('.picker');
if(pk){try{if(sessionStorage.getItem('pickOpen')){pk.open=true;sessionStorage.removeItem('pickOpen')}}catch(e){}
pk.addEventListener('submit',function(){try{sessionStorage.setItem('pickOpen','1')}catch(e){}});
document.addEventListener('click',function(e){if(pk.open&&!pk.contains(e.target))pk.open=false})}
var panes=[].slice.call(box.children),tabs=[].slice.call(document.querySelectorAll('.sort a')),cur,timer;
function mark(i){tabs.forEach(function(t,n){t.className=n===i?'on':''})}
function near(){return Math.max(0,Math.min(panes.length-1,Math.round(box.scrollLeft/box.clientWidth)))}
function settle(){var i=near();mark(i);panes.forEach(function(p,n){p.inert=n!==i});
if(i!==cur){cur=i;history.replaceState(null,'',tabs[i].getAttribute('href'))}}
box.addEventListener('scroll',function(){mark(near());clearTimeout(timer);timer=setTimeout(settle,120)},{passive:true});
var x0,y0,out;   // 端で外側へ払ったとき、ブラウザの「前のページに戻る」を働かせない
box.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;y0=e.touches[0].clientY;out=null},{passive:true});
box.addEventListener('touchmove',function(e){if(e.touches.length>1)return;var dx=e.touches[0].clientX-x0,dy=e.touches[0].clientY-y0;
if(out===null&&(dx||dy))out=Math.abs(dx)>Math.abs(dy)&&(dx>0?box.scrollLeft<=1:box.scrollLeft>=box.scrollWidth-box.clientWidth-1);
if(out&&e.cancelable)e.preventDefault()},{passive:false});
tabs.forEach(function(t,i){t.addEventListener('click',function(e){e.preventDefault();box.scrollTo({left:i*box.clientWidth,behavior:'smooth'})})});
cur=Math.max(0,tabs.findIndex(function(t){return t.className==='on'}));
function place(){box.scrollLeft=cur*box.clientWidth}
place();settle();addEventListener('resize',place);
// 判断して画面が更新されても、見ていた位置に戻す
var key='at:'+panes.length;
function keep(){try{sessionStorage.setItem(key,JSON.stringify([tabs[near()].getAttribute('href'),panes[near()].scrollTop]))}catch(e){}}
document.addEventListener('submit',function(e){if(e.target.className!=='view'&&e.target.className!=='pick')keep()});
document.addEventListener('keep',keep);
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(a&&/^\/(?:event\/|settings)/.test(a.getAttribute('href')))keep()});
try{var old=JSON.parse(sessionStorage.getItem(key));sessionStorage.removeItem(key);if(old&&old[0]===tabs[cur].getAttribute('href'))panes[cur].scrollTop=old[1]}catch(e){}
// カレンダー: 月の切り替えと、日付を押したときの詳細
var mons=[].slice.call(document.querySelectorAll('.mon')),mi=0;
function day(m,d){[].forEach.call(m.querySelectorAll('.cal>button'),function(b){b.classList.toggle('pickd',b.value===d)});
[].forEach.call(m.querySelectorAll('.info'),function(x){var on=x.getAttribute('data-d')===d;if(on&&!x.open)x.showModal();if(!on&&x.open)x.close()})}
function month(i){mi=i;mons.forEach(function(m,n){m.classList.toggle('on',n===i);day(m,'')});fit(mons[i])}
// 日付の枠に3行入らない画面では、名前を減らして最後の行を「+N」にする
function fit(m){if(!m)return;[].forEach.call(m.querySelectorAll('.cal>button.has'),function(b){
if(b._h===undefined)b._h=b.innerHTML;else b.innerHTML=b._h;var n=+b.getAttribute('data-n');
while(b.scrollHeight>b.clientHeight+1){var it=b.querySelectorAll('i');if(it.length<2)break;it[it.length-1].remove();
var e=b.querySelector('em'),k=n-it.length+1;if(!e){e=document.createElement('em');b.appendChild(e)}e.textContent='+'+k;e.setAttribute('aria-label','ほか'+k+'件')}})}
function fitOn(){fit(document.querySelector('.mon.on'))}
fitOn();addEventListener('resize',fitOn);
mons.forEach(function(m,i){[].forEach.call(m.querySelectorAll('.info'),function(x){x.addEventListener('close',function(){if(m.querySelector('.pickd')&&m.querySelector('.pickd').value===x.getAttribute('data-d'))day(m,'')})});
m.addEventListener('click',function(e){if(e.target.className==='info')return day(m,'');var b=e.target.closest('button');if(!b)return;
if(b.className==='prev')month(i-1);else if(b.className==='next')month(i+1);else if(b.className==='shut')day(m,'');else if(b.classList.contains('has'))day(m,b.value)});
m.querySelector('.prev').disabled=!i;m.querySelector('.next').disabled=i===mons.length-1});
if(mons.length){try{var at=JSON.parse(sessionStorage.getItem('cal'));sessionStorage.removeItem('cal');if(at&&mons[at[0]]){month(at[0]);day(mons[mi],at[1])}}catch(e){}
var keepCal=function(){try{var p=mons[mi].querySelector('.pickd');sessionStorage.setItem('cal',JSON.stringify([mi,p?p.value:'']))}catch(x){}};
document.addEventListener('keep',keepCal);document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a.gear'))keepCal()});document.querySelector('.months').addEventListener('click',function(e){if(e.target.closest('a'))keepCal()})}
// 公演を選ぶ欄: 選ぶまでボタンを押せないようにし、まとめて選べるようにする
[].forEach.call(document.querySelectorAll('form.many'),function(f){
var all=f.querySelector('.all'),each=[].slice.call(f.querySelectorAll('.one')),btns=f.querySelectorAll('button:not([formnovalidate])');
function sync(){var n=each.filter(function(x){return x.checked}).length;[].forEach.call(btns,function(b){b.disabled=!n});all.checked=n===each.length}
all.addEventListener('change',function(){each.forEach(function(x){x.checked=all.checked});sync()});
each.forEach(function(x){x.addEventListener('change',sync)});sync()});
})();
};
