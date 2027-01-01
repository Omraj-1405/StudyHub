'use strict';
// All links are checked locally. Opening a link is the only time the browser visits its target.
const SharedLinks=(()=>{
 class LinkError extends Error {}
 const blocked='This link is blocked. Adult sites aren’t allowed on StudyHub.';
 const invalid='Enter a valid web address, such as github.com/username.';
 const obscured='Use the original website link instead of a shortened or hidden destination.';
 const adult=/porn|xvideos?|xnxx|xhamster|xnxvideos|redtube|youporn|tube8|spankbang|henta[i1]|rule34|onlyfans|fansly|manyvids|brazzers|chaturbate|stripchat|livejasmin|cam4\.com|bongacams|myfreecams|adultfriendfinder|beeg\.com|eporner|tnaflix|javhd|nhentai|literotica|sexvideos?|sextube|sexcams?|sexchat|sexstories|adultvideos|nudevista|adulttime|hardcoresex|xxxvideos|xconfessions|drtuber|erome\.com|motherless\.com|fapello|hqporner|crazyshit|redgifs\.com|(?:^|[./?&=_-])(?:xxx|nsfw|sex|adult|18plus|18\+|xxxmovies)(?:[./?&=_#-]|$)/i;
 const shortener=/(^|\.)(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|shorturl\.at|is\.gd|rb\.gy|tiny\.cc|ow\.ly|rebrand\.ly|goo\.gl|buff\.ly|bl\.ink|short\.io|lnkd\.in|urlzs\.com|v\.gd|s\.id|clck\.ru)$/i;
 const compressed=v=>v.toLowerCase().normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g,'');
 function inspect(url){
  let s=compressed(url.href);
  // Also catch nested and escaped destinations in common redirect links.
  for(let i=0;i<4;i++){
   const flat=s.replace(/[-_\s]/g,'');
   if(adult.test(s)||adult.test(flat))throw new LinkError(blocked);
   const next=s.replace(/%([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
   if(next===s)break;
   s=compressed(next);
  }
  const host=url.hostname.replace(/\.$/,'');
  if(/^\d+(?:\.\d+){3}$/.test(host)||shortener.test(host)&&host!=='maps.app.goo.gl')throw new LinkError(obscured);
  if(s.includes('%25')||/(?:[?&])(?:url|next|redirect|redirect_uri|dest|target|u)=https?:\/\/(?:www\.)?(?:bit\.ly|tinyurl\.com|t\.co|is\.gd)\b/.test(s))throw new LinkError(obscured);
 }
 function normalise(raw){
  let v=String(raw||'').trim();
  if(!v)return '';
  if(v.length>2500||/[\x00-\x20\\<>"\u007f]/.test(v))throw new LinkError(invalid);
  if(/^\/\//.test(v))v='https:'+v;
  if(!/^https?:\/\//i.test(v)){
   if(/^[a-z][a-z\d+.-]*:(?!\d+(?:\/|$))/i.test(v))throw new LinkError(invalid);
   v='https://'+v;
  }
  let url;
  try{url=new URL(v)}catch{throw new LinkError(invalid)}
  const host=url.hostname.replace(/\.$/,'');
  if(!/^https?:$/.test(url.protocol)||url.username||url.password||!host.includes('.')||
    !host.split('.').every(p=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(p)))throw new LinkError(invalid);
  inspect(url);
  return url.href;
 }
 function safe(raw){try{return normalise(raw)}catch{return ''}}
 function label(href){
  const u=new URL(href),host=u.hostname.replace(/^www\./,'');
  if(/(^|\.)instagram\.com$/.test(host))return /\/reels?\//i.test(u.pathname)?'Watch Instagram Reel':'Open Instagram';
  if(/(^|\.)(youtube\.com|youtu\.be)$/.test(host))return 'Watch on YouTube';
  return 'Open '+host;
 }
 // Work on plain source spans before emitting HTML. Never run Markdown over an anchor's attributes.
 const links=/(^|[^\w@.-])((?:https?:\/\/|www\.|(?:[a-z0-9-]{1,63}\.)+(?:com|org|net|in|io|app|dev|edu|gov|co|me|ly|be|ai|xyz|tv|info|tech|link|online|site|xxx|porn|sex|gg|gl|to|us|uk|de|cc|gd|at|eu|school|ac|live|page|space|social|cloud|academy|video|pro)\b)[^\s<>"'`]*)/gi;
 function visit(value,fn){
  const re=new RegExp(links.source,links.flags);
  for(const match of String(value||'').matchAll(re)){
   let token=match[2].replace(/[.,;:!?*…\]}।]+$/u,'');
   if(token.endsWith(')')){
    const extra=token.split(')').length-token.split('(').length;
    if(extra>0)token=token.slice(0,-Math.min(extra,token.match(/\)+$/)[0].length));
   }
   fn(token,match.index+match[1].length);
  }
 }
 function check(value){
  visit(value,token=>{try{normalise(token)}catch(e){if(e.message!==invalid)throw e}});
 }
 function richText(source,format){
  let result='',cursor=0;
  visit(source,(token,start)=>{
   result+=format(source.slice(cursor,start));
   try{
    const href=normalise(token);
    result+=external(href,esc(token),label(href),'inline-link');
   }catch(e){result+=e.message===invalid?esc(token):'<span class="muted">[Link blocked]</span>'}
   cursor=start+token.length;
  });
  return result+format(source.slice(cursor));
 }
 function card(value){
  const href=safe(value);if(!href)return '';
  const url=new URL(href);
  return external(href,icon('link',17)+`<span><b>${esc(label(href))}</b><small>${esc(url.hostname+url.pathname)}</small></span>`+icon('external',16),label(href),'shared-link');
 }
 return {normalise,safe,check,richText,card,label,LinkError};
})();
