/* The existing cargo payout receipt, shared by deliveries and port sales. */
(() => {
  'use strict';
  const receipts=new WeakMap(),latinumIcon='startup/resources/latinum.png';
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=value=>Math.max(0,Number(value)||0).toLocaleString();
  function clear(root){
    const receipt=receipts.get(root);if(!receipt)return;
    cancelAnimationFrame(receipt.frame);clearTimeout(receipt.timer);receipt.node.remove();receipts.delete(root);
  }
  function show(root,{host,state,amount,destination,title='Cargo delivered'}){
    if(!host||!Number.isFinite(amount)||amount<=0)return;
    clear(root);
    const node=document.createElement('div'),receipt={node,frame:null,timer:null};
    node.className='encounter-cargo-paid';node.setAttribute('aria-hidden','true');
    node.innerHTML=`<div class="encounter-paid-top"><span>${safe(title)} &middot; ${safe(destination)}</span><b>PAID</b></div>
      <div class="encounter-paid-credit"><img class="encounter-paid-latinum" src="${latinumIcon}" alt="">
        <div><strong data-payment-amount="${amount}">+0</strong><small>LATINUM RECEIVED</small></div></div>
      <div class="encounter-paid-track"><i></i></div>`;
    receipts.set(root,receipt);host.appendChild(node);
    const label=node.querySelector('[data-payment-amount]');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)label.textContent=`+${number(amount)}`;
    else{
      const started=performance.now();
      const count=now=>{
        if(receipts.get(root)!==receipt)return;
        const progress=Math.min(1,(now-started)/620);
        label.textContent=`+${number(Math.round(amount*(1-(1-progress)**3)))}`;
        receipt.frame=progress<1?requestAnimationFrame(count):null;
      };
      receipt.frame=requestAnimationFrame(count);
    }
    receipt.timer=setTimeout(()=>clear(root),2200);
    window.nativeGameSounds?.payment(state);
  }
  window.nativePortPayment=Object.freeze({show,clear});
})();
