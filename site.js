(function(){
  var root=document.documentElement;
  function setLang(l){
    root.lang=l;
    document.querySelectorAll('[data-tr-name]').forEach(function(f){
      f.textContent=f.getAttribute('data-'+l+'-name');
      var img=f.parentNode.querySelector('img'); if(img) img.alt=f.textContent;
    });
    try{localStorage.setItem('lang',l)}catch(e){}
  }
  var saved=null;try{saved=localStorage.getItem('lang')}catch(e){}
  var q=new URLSearchParams(location.search).get('lang');
  setLang(q||saved||((navigator.language||'tr').toLowerCase().indexOf('tr')===0?'tr':'en'));
  document.querySelector('.lang').addEventListener('click',function(){setLang(root.lang==='tr'?'en':'tr')});

  var nav=document.querySelector('.nav'), menu=document.querySelector('.menu');
  menu.addEventListener('click',function(){nav.classList.toggle('open');menu.textContent=nav.classList.contains('open')?'✕':'☰'});

  var lb=document.querySelector('.lightbox');
  if(lb){
    document.querySelectorAll('.gallery figure').forEach(function(f){
      f.addEventListener('click',function(){
        var img=f.querySelector('img');
        lb.querySelector('img').src=img.getAttribute('data-full')||img.src;
        lb.querySelector('p').textContent=f.querySelector('figcaption').textContent+' · © Eastanbirds';
        lb.hidden=false;
      });
    });
    lb.addEventListener('click',function(){lb.hidden=true});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')lb.hidden=true});
  }
})();
