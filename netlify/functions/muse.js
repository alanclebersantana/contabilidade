/* =====================================================================
   Contabilidade Milhas Plus - porta de entrada do Muse (agente de IA)
   Função do Netlify, sem dependências. Fica em /api/muse.

   - Cada pessoa tem a própria chave (criada em Ajustes). No banco fica só o resumo (hash) da chave.
   - A chave de um setor só enxerga e lança no próprio setor; a de administrador enxerga tudo.
   - As contas são feitas pelo MESMO código da tela (trecho NUCLEO, gerado na montagem), para os números baterem.
   - Lê e grava no Firestore com a conta de serviço guardada na variável FIREBASE_SA do Netlify.
   - Nada é apagado por aqui: o Muse consulta e lança; corrigir ou excluir é pela tela.
   ===================================================================== */
'use strict';
process.env.TZ = 'UTC';
const crypto = require('crypto');
const NUCLEO = "\nconst $=q=>document.querySelector(q),esc=s=>String(s??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));\nconst c2=v=>Math.round(v*100)/100+0,sm=(L,f)=>c2(L.reduce((s,x)=>s+f(x),0));\nconst R=(v,s)=>(v<0?'−':s&&v>0?'+':'')+'R$\\u00a0'+Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),I=v=>Math.round(v).toLocaleString('pt-BR'),C=v=>v<0?'n':v>0?'p':'';\nconst iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),dd=s=>new Date(s+'T12:00:00'),mais=(s,n)=>{const d=dd(s);d.setDate(d.getDate()+n);return iso(d)},br=s=>s.split('-').reverse().join('/');\n/* \"1.500\" é mil e quinhentos; \"27,5\" é vinte e sete e meio */\nfunction num(s){s=String(s??'').replace(/[^\\d,.\\-]/g,'');if(/,/.test(s)&&!/,\\d{3}\\.\\d/.test(s))s=s.replace(/\\./g,'').replace(',','.');else if(/^-?\\d{1,3}(\\.\\d{3})+$/.test(s))s=s.replace(/\\./g,'');else s=s.replace(/,/g,'');const n=parseFloat(s);return isFinite(n)?n:0}\nconst uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);\nconst SET={fin:['Financeiro','M3 7h18v12H3zM3 11h18M7 15h4'],pos:['Pós-vendas','M4 12a8 8 0 1 0 3-6.2M4 4v4h4'],nos:['Pontos Nossos','M4 9a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'],forn:['Fornecimento','M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9'],ctrl:['Controle de Pontos Latam','M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8 12l3 3 5-6'],emi:['Emissão','M3 13l18-9-6 17-3-7z'],rh:['RH','M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 7M19 15c2 1 3 3 3 6']};\nconst NS=Object.keys(SET).length,CIAS=['LATAM','Smiles','Azul','Outra'];\nconst IC={painel:'M4 13h7V4H4zM13 20h7v-9h-7zM13 4v4h7V4zM4 20h7v-4H4z',mais:'M5 12h.01M12 12h.01M19 12h.01',conc:'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',conf:'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'};\nconst svg=d=>`<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"${d}\"/></svg>`;\nconst CLE={entrada:'Venda de emissão',outra:'Outra entrada',transf:'Entre contas próprias'};\nconst CLS={fornecedor:'Emissão (fornecedor)',devolucao:'Devolução',cancelamento:'Cancelamento',prejuizo:'Prejuízo',rh:'Gasto do RH',transf:'Entre contas próprias'};\nconst HOJE=iso(new Date()),ONT=mais(HOJE,-1),KEY='contab-mp';\n/* ---------- dados de exemplo ---------- */\nfunction trocar(x){S=x;idx()}\nconst vazio=()=>({dia:{},prej:[],bancos:[],cfg:{caixa:0,est:0,desde:HOJE,mil:30},ext:[],conc:{},apel:{},canc:[],volta:[],des:[],emi:[],rh:[],bloq:[],regras:{},concl:{},fech:{},pos:{forn:[],ctrl:[]}});\nvar S=null;let V={pag:'painel',dia:HOJE,quem:'adm'};\nfunction gravar(){RS.clear();SY.salvar()}\n/* ---------- conciliação com o Registro de Vendas ----------\n   Entrada = venda recebida do cliente. Saída = custo pago ao fornecedor.\n   Sozinho só quando o valor bate no centavo E o nome (ou o localizador) confirma. O resto vira sugestão ou fica para a mão. */\nlet LK={E:new Map,S:new Map},EM=new Map;\nfunction idx(){RS.clear();EM=new Map(S.emi.map(e=>[e.id,e]));LK={E:new Map,S:new Map};S.ext.forEach(x=>{const c=S.conc[x.id];if(c)c.e.forEach(i=>LK[x.valor>0?'E':'S'].set(i,x))})}\nconst concilia=x=>x.valor>0?x.cls==='entrada':x.cls==='fornecedor';\nconst FORA=new Set('PIX ENVIADO RECEBIDO RECEBIDA ENVIADA TED DOC TRANSF TRANSFERENCIA PAGAMENTO PAGTO REF LTDA MEI EIRELI DAS DOS CONTA CORRENTE PARA QRCODE'.split(' ')),PLV=new Map;\nconst plv=t=>{let r=PLV.get(t);if(!r){r=chD(t).split(/[^A-Z]+/).filter(p=>p.length>2&&!FORA.has(p));PLV.set(t,r)}return r};\n/* 2 = mesmo nome, 1 = parte do nome, 0 = outro */\nfunction nomeIgual(desc,nome){if(S.apel[chD(desc)]===nome)return 2;const a=plv(desc),b=plv(nome);if(!a.length||!b.length)return 0;const n=b.filter(p=>a.includes(p)).length;return n>=2||(n===1&&b.length===1&&b[0].length>3)?2:n?1:0}\n/* Cancelamento pago × registrado. O Financeiro não vê o registro, o Pós-vendas não vê o pagamento: só o administrador.\n   Sozinho só com valor no centavo e nome ou localizador */\nfunction acharC(x){if(x.valor>0)return null;const V0=-x.valor,rej=new Set(x.rej||[]),tk=new Set(x.desc.toUpperCase().split(/[^A-Z0-9]+/)),L=S.canc.filter(c=>c.v>0&&!c.ext&&!rej.has(c.id)&&c.data<=mais(x.data,3)).map(c=>({c,dif:c2(V0-c.v),n:tk.has(c.loc)?3:nomeIgual(x.desc,c.nome||'')}));\n const t=(f,mot,auto)=>{const q=L.filter(f).sort((a,b)=>Math.abs(a.dif)-Math.abs(b.dif)||a.c.data.localeCompare(b.c.data))[0];return q&&{c:q.c,dif:q.dif,mot:typeof mot==='function'?mot(q):mot,auto:!!auto&&!x.mao}};\n return t(q=>!q.dif&&q.n>=2,q=>q.n===3?'localizador na descrição':'mesmo valor e nome',true)||t(q=>q.n>=2&&Math.abs(q.dif)<=Math.max(5,V0*.02),'mesmo nome, valor muito próximo')||t(q=>!q.dif,'mesmo valor, nome diferente')||(x.cls==='cancelamento'?t(q=>q.n>=2,'mesmo nome, valor diferente'):null)}\nconst deC=x=>S.canc.find(c=>c.ext===x.id);\nfunction ligarC(x,c,modo,mot){soltarExt(x.id);x.cls='cancelamento';c.ext=x.id;c.modo=modo;c.lig=mot}\nconst pendente=x=>concilia(x)&&!S.conc[x.id];\nconst chv=A=>A.map(e=>e.id).sort().join('+');\nfunction achar(x){\n const en=x.valor>0,V0=Math.abs(x.valor),lk=en?LK.E:LK.S,f=en?'venda':'custo',nk=en?'cli':'forn',ini=mais(x.data,-60),perto=mais(x.data,-10),fi=mais(x.data,2),rej=new Set(x.rej||[]);\n const ab=S.emi.filter(e=>!lk.has(e.id)&&e.data>=ini&&e.data<=fi&&e[f]>0&&(en||!e.nos)),dz=(A)=>c2(V0-A.reduce((s,e)=>s+e[f],0)),ok=(A,mot,auto)=>A.length&&!rej.has(chv(A))?{A,mot,dif:dz(A),auto:!!auto&&Math.abs(dz(A))<.005&&!x.mao}:null;\n const tk=new Set(x.desc.toUpperCase().split(/[^A-Z0-9]+/)),Lc=ab.filter(e=>tk.has(e.loc));if(Lc.length){const r=ok(Lc,'localizador na descrição',true);if(r)return r}\n const nm=new Map,nv=e=>{const n=e[nk];if(!nm.has(n))nm.set(n,nomeIgual(x.desc,n));return nm.get(n)};\n const N=ab.filter(e=>nv(e)===2).sort((a,b)=>a.data.localeCompare(b.data)),Np=N.filter(e=>e.data>=perto),ig=e=>Math.abs(e[f]-V0)<.005;\n let r;/* lote da planilha: mesmo nome e mesma data e hora de pagamento (ou de recebimento), somando o valor exato */\n const lf=en?'lr':'lp',df=en?'rec':'pg',lt=new Map;ab.forEach(e=>{if(e[lf]&&Math.abs(dd(e[df])-dd(x.data))<1.8e8)lt.has(e[lf])?lt.get(e[lf]).push(e):lt.set(e[lf],[e])});\n for(const A of lt.values())if(Math.abs(dz(A))<.005){const n=nv(A[0]);if(r=ok(A,n===2?'lote da planilha: nome, data e valor':'lote da planilha: mesma data e valor, nome diferente',n===2))return r}\n const um=Np.filter(ig);for(const e of um)if(r=ok([e],'mesmo valor e nome',true))return r;\n const gr=new Map;Np.forEach(e=>{const k=e[nk]+'|'+e.data;gr.has(k)?gr.get(k).push(e):gr.set(k,[e])});\n const pn=new Map;N.forEach(e=>{pn.has(e[nk])?pn.get(e[nk]).push(e):pn.set(e[nk],[e])});\n for(const A of[...gr.values(),...pn.values()])if(A.length>1&&Math.abs(dz(A))<.005&&(r=ok(A,'soma das emissões e nome',true)))return r;\n /* algumas emissões do mesmo nome que somam o valor exato */\n for(const A of pn.values()){const B=A.slice(-26).filter(e=>e[f]<=V0+.004).sort((a,b)=>b[f]-a[f]),al=Math.round(V0*100);let q=0,ach=null;const vai=(i,re,L)=>{if(ach||++q>30000)return;if(re===0){if(L.length>1&&!rej.has(chv(L)))ach=L;return}if(L.length>=4)return;for(let j=i;j<B.length&&!ach;j++){const c=Math.round(B[j][f]*100);if(c<=re)vai(j+1,re-c,[...L,B[j]])}};vai(0,al,[]);if(ach)return ok(ach,ach.length+' emissões que somam este valor')}\n /* o cliente pagou o grupo todo, menos uma ou duas */\n for(const A of[...gr.values(),...pn.values()]){const so=-dz(A);if(A.length<3||so<=0)continue;for(let i=0;i<A.length;i++){if(Math.abs(A[i][f]-so)<.005&&(r=ok(A.filter((_,k)=>k!==i),'todas do mesmo nome, menos 1')))return r;for(let j=i+1;j<A.length;j++)if(A.length>4&&Math.abs(A[i][f]+A[j][f]-so)<.005&&(r=ok(A.filter((_,k)=>k!==i&&k!==j),'todas do mesmo nome, menos 2')))return r}}\n const ex=ab.filter(ig).sort((a,b)=>nv(b)-nv(a)||b.data.localeCompare(a.data));for(const e of ex)if(r=ok([e],nv(e)?'mesmo valor, parte do nome':'mesmo valor, nome diferente'))return r;\n const px=(A,lim)=>A.map(q=>[q,Math.abs(dz(q))]).filter(q=>q[1]<=lim).sort((a,b)=>a[1]-b[1]);\n for(const[q]of px([...N.map(e=>[e]),...gr.values()],Math.max(5,V0*.015)))if(r=ok(q,'mesmo nome, valor muito próximo'))return r;\n for(const[q]of px(ab.filter(e=>nv(e)===1).map(e=>[e]),Math.max(2,V0*.004)))if(r=ok(q,'parte do nome, valor muito próximo'))return r;\n return null}\nfunction ligar(x,A,modo,mot){S.conc[x.id]={e:A.map(e=>e.id),modo,mot,dif:c2(Math.abs(x.valor)-A.reduce((s,e)=>s+e[x.valor>0?'venda':'custo'],0))};A.forEach(e=>LK[x.valor>0?'E':'S'].set(e.id,x))}\nfunction soltarExt(id){delete S.conc[id];idx()}\n/* Sai do banco de entrada e entra no banco de saída, mesmo valor, até 1 dia: é dinheiro da própria empresa. */\nconst BC=id=>S.bancos.find(b=>b.id===id);let TR=0;\nfunction parear(){TR=0;const lv=x=>!x.mao&&!x.par&&x.b&&(x.cls==='transf'||(concilia(x)&&!S.conc[x.id])),I0=S.ext.filter(x=>x.valor>0&&lv(x));\n if(I0.length)S.ext.forEach(x=>{if(x.valor>=0||!lv(x))return;const a=BC(x.b),y=I0.filter(y=>{if(y.par||y.b===x.b||Math.abs(y.valor+x.valor)>.004||Math.abs(dd(y.data)-dd(x.data))>9e7)return false;const b=BC(y.b);return a&&b&&(a.tipo==='entrada'||b.tipo==='saida'||(x.cls==='transf'&&y.cls==='transf'))}).sort((p,q)=>Math.abs(dd(p.data)-dd(x.data))-Math.abs(dd(q.data)-dd(x.data)))[0];if(y){x.cls=y.cls='transf';x.par=y.id;y.par=x.id;TR++}})}\nfunction despar(x){if(!x||!x.par)return;const y=S.ext.find(e=>e.id===x.par);delete x.par;if(y){delete y.par;y.cls=y.valor>0?'entrada':'fornecedor'}}\nconst saldoB=(b,d)=>c2((b.saldo||0)+sm(S.ext.filter(x=>x.b===b.id&&x.data>=S.cfg.desde&&x.data<=d),x=>x.valor));\nfunction conciliar(L){let n=0;parear();L.forEach(x=>{if(x.valor<0&&x.cls==='cancelamento'&&!deC(x)){const q=acharC(x);if(q&&q.auto)ligarC(x,q.c,'auto',q.mot);return}if(!pendente(x))return;const r=achar(x);if(r&&r.auto){ligar(x,r.A,'auto',r.mot);n++}});return n}\n/* mesma pessoa e mesmo valor de algo que já foi pago */\nfunction repetido(x){const f=x.valor>0?'venda':'custo',nk=x.valor>0?'cli':'forn',lk=x.valor>0?LK.E:LK.S;const e=S.emi.find(e=>lk.has(e.id)&&S.conc[lk.get(e.id).id].e.length===1&&Math.abs(e[f]-Math.abs(x.valor))<.005&&nomeIgual(x.desc,e[nk])===2);return e&&{e,x:lk.get(e.id)}}\n/* ---------- a conta ----------\n   O Financeiro só registra o que entrou e o que saiu da conta: isso forma o caixa, não o resultado.\n   O lucro da emissão conta no dia da emissão; o caixa é explicado pelo dia em que o cliente pagou e o fornecedor recebeu.\n   Os outros setores explicam esses valores e formam o resultado: Pós-vendas (cancelamentos, reembolsos, prejuízos, deságios), Emissão, RH, pontos.\n   O extrato é conferência opcional e nunca soma. Pagamento a fornecedor não entra: já é o custo dentro do lucro da emissão.\n   O valor registrado pelo pós-vendas não soma: conta o pagamento do Financeiro, no dia em que saiu. Gasto do RH vinculado ao extrato conta uma vez.\n   Pontos nossos somam ao voltar para o estoque. De fornecedor externo ficam negativos até serem usados ou o valor ser devolvido. */\nfunction calc(d){\n const D=k=>S[k].filter(x=>x.data===d),ext=D('ext'),cl=k=>sm(ext.filter(x=>x.cls===k&&x.valor<0),x=>-x.valor),rhx=new Set(S.rh.map(x=>x.ext).filter(Boolean)),lig=new Set(S.canc.map(x=>x.ext).filter(Boolean));\n const o={ext,emi:D('emi'),canc:D('canc'),volta:D('volta'),des:D('des'),rh:D('rh')};o.emT=o.emi;o.pl=o.emT.filter(e=>e.pl);o.emi=o.emT.filter(e=>!e.pl);o.plv=sm(o.pl,e=>e.lucro);o.un=o.emT.filter(e=>e.nos&&e.pl!=='canc'&&e.pts>0);\n for(const k in CLS)o['c_'+k]=cl(k);\n o.xe=sm(ext.filter(x=>x.valor>0&&x.cls!=='transf'),x=>x.valor);o.xs=sm(ext.filter(x=>x.valor<0&&x.cls!=='transf'),x=>-x.valor);o.dg=S.dia[d]||{};o.ent=o.dg.e||0;o.sai=o.dg.s||0;\n o.lu=sm(o.emi.filter(x=>x.lucro>0),x=>x.lucro);o.pj=sm(o.emi.filter(x=>x.lucro<0),x=>x.lucro);\n o.pc=ext.filter(pendente);o.au=ext.filter(x=>S.conc[x.id]);\n const VT=S.volta;o.nn=VT.filter(x=>x.st==='nosso'&&x.dc===d);o.vo=sm(o.nn,x=>x.v);o.novos=VT.filter(x=>x.st==='novo'&&x.data<=d);\n o.exE=sm(VT.filter(x=>x.st==='ext'&&x.dc===d),x=>x.v);o.exS=sm(VT.filter(x=>x.st==='ext'&&x.dr===d),x=>x.v);o.exA=VT.filter(x=>x.st==='ext'&&x.dc<=d&&(!x.dr||x.dr>d));o.exT=sm(o.exA,x=>x.v);o.de=sm(o.des,x=>x.v);\n o.rhSem=[];o.rhT=c2(sm(o.rh,x=>x.v)+sm(o.rhSem,x=>-x.valor));\n for(const s of['forn','ctrl']){const P=S.pos[s];o[s]={p:sm(P,x=>x.p),v:sm(P,x=>x.p*x.m/1000),temp:sm(S.bloq.filter(b=>b.set===s&&b.t==='temp'),b=>b.p),perm:sm(S.bloq.filter(b=>b.set===s&&b.t==='perm'&&b.data===d),b=>b.p*b.m/1000)}}\n o.prej=D('prej');o.pjv=sm(o.prej,x=>x.v);o.cav=sm(o.canc,c=>c.v||0);o.devX=sm(S.volta.filter(x=>x.st==='ext'&&x.sit==='devolvido'&&x.dr===d),x=>x.v);\n o.recD=S.emi.filter(x=>x.rec===d);o.pgD=S.emi.filter(x=>x.pg===d);o.EX={e:[['Emissão: recebido de clientes no dia',sm(o.recD,x=>x.venda)],['Pontos Nossos: valor devolvido por fornecedor',o.devX]],s:[['Emissão: pago a fornecedores no dia',sm(o.pgD,x=>x.custo)],['Pós-vendas: cancelamentos e reembolsos',o.cav],['Pós-vendas: prejuízos',o.pjv],['RH: gastos',o.rhT]]};\n o.xE=sm(o.EX.e,x=>x[1]);o.xS=sm(o.EX.s,x=>x[1]);o.dE=c2(o.ent-o.xE);o.dS=c2(o.sai-o.xS);\n o.ef={fin:0,pos:c2(-o.cav-o.pjv-o.de+o.plv),nos:c2(-o.exE+o.exS),forn:-o.forn.perm,emi:c2(o.lu+o.pj),rh:-o.rhT,ctrl:-o.ctrl.perm};\n o.res=c2(Object.values(o.ef).reduce((a,b)=>a+b,0));\n o.semPos=S.ext.filter(x=>x.cls==='cancelamento'&&x.valor<0&&x.data<=d&&!lig.has(x.id));o.semFin=S.canc.filter(x=>!x.ext&&x.v>0&&x.data<=d);o.dev=sm(o.semFin,x=>x.v);\n o.cx=c2(S.cfg.caixa+sm(Object.entries(S.dia).filter(([k])=>k>=S.cfg.desde&&k<=d),([,q])=>(q.e||0)-(q.s||0)));\n o.es=S.fech[d]&&d!==HOJE?S.fech[d].es:c2(o.forn.v+o.ctrl.v);o.pat=c2(o.cx+o.es);o.rec=sm(S.emi.filter(x=>x.pl!=='canc'&&x.data<=d&&!(x.rec&&x.rec<=d)),x=>x.venda);o.apg=sm(S.emi.filter(x=>!x.nos&&x.pl!=='canc'&&x.data<=d&&!(x.pg&&x.pg<=d)),x=>x.custo);\n o.cc=S.concl[d]||{};o.nc=Object.keys(SET).filter(k=>o.cc[k]).length;o.f=S.fech[d];if(o.f&&o.f.so){o.ef=o.f.ef;o.res=o.f.res}return o}\nconst resumo=o=>({res:o.res,cx:o.cx,es:o.es,ef:o.ef,ent:o.ent,sai:o.sai,xe:o.xE,xs:o.xS,n:o.emi.length});\n/*@nucleo*/\nconst NOSSO=f=>/CONTAS? NOSSAS?/.test(chN(f||''));   /* só quem está escrito como conta nossa; \"Fulano (Milhas Plus)\" é fornecedor externo */\nconst PERDA=st=>{st=chN(st||'');return /CANCEL/.test(st)?'canc':/PREJU/.test(st)?'prej':/DESAG/.test(st)?'des':/BILHETE CAIU/.test(st)?'caiu':''};\nconst PLN={canc:'Canceladas',prej:'Prejuízos',des:'Deságios',caiu:'Bilhetes que caíram'};\nconst linhasPlanilha=(ms,meses)=>{const E=[];\n ms.forEach((d,mi)=>{const i=Object.fromEntries(d.campos.map((k,j)=>[k,j])),oc={},aba=d.aba||meses[mi];\n  d.linhas.forEach(r=>{const loc=String(r[i.loc]||'').trim().toUpperCase(),st=String(r[i.status]||'').trim(),pl=PERDA(st),venda=c2(+r[i.venda]||0),custo=c2(+r[i.cct]||0),lucro=c2(+r[i.lucro]||0),pts=Math.round(+r[i.milhas]||0);\n   if(!loc||(!venda&&!custo&&!lucro&&!pts&&!pl))return;const n=oc[loc]=(oc[loc]||0)+1,forn=String(r[i.forn]||'').trim(),nos=NOSSO(forn);\n   const data=/^\\d{4}-\\d{2}-\\d{2}/.test(String(r[i.data]))?String(r[i.data]).slice(0,10):meses[mi]+'-01';\n   const e={id:aba+'|'+loc+'|'+n,data,loc,cli:String(r[i.cli]||'').trim(),forn,cia:String(r[i.cia]||'').trim(),st,venda,custo,cst:c2(+r[i.cst]||0),lucro,pts,ml:+r[i.milheiro]||0};\n   if(nos)e.nos=1;if(pl)e.pl=pl;\n   const dr=/^\\d{4}-\\d{2}-\\d{2}/.test(String(r[i.rec]))?String(r[i.rec]):'',dp=/^\\d{4}-\\d{2}-\\d{2}/.test(String(r[i.pg]))?String(r[i.pg]):'';\n   if(/RECEBID/.test(chN(st))||dr){e.rec=dr?dr.slice(0,10):data;if(dr)e.lr=chN(e.cli)+'|'+dr}\n   if(!nos&&dp){e.pg=dp.slice(0,10);e.lp=chN(forn)+'|'+dp}   /* a caixinha PAGO não é usada: vale a DATA DE PAGAMENTO */\n   E.push(e)})});\n return E.sort((a,b)=>a.data.localeCompare(b.data))};\nconst mesesLidos=()=>[0,1,2,3].map(i=>{const d=dd(HOJE.slice(0,8)+'01');d.setMonth(d.getMonth()-i);return iso(d).slice(0,7)});\n";
const PROJETO = 'contabilidade-mp';
const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJETO + '/databases/(default)/documents';
const SETORES = { fin: 'Financeiro', pos: 'Pós-vendas', nos: 'Pontos Nossos', forn: 'Fornecimento', ctrl: 'Controle de Pontos Latam', emi: 'Emissão', rh: 'RH' };

/* ---------- conta de serviço -> token do Google ---------- */
let TOK = null;
const b64 = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
async function token() {
  if (TOK && TOK.ate > Date.now() + 60000) return TOK.t;
  let sa; try { sa = JSON.parse(process.env.FIREBASE_SA || ''); } catch (e) { sa = null; }
  if (!sa || !sa.client_email || !sa.private_key) throw falha(503, 'O servidor do Muse ainda não foi configurado (falta a conta de serviço no Netlify).');
  const agora = Math.floor(Date.now() / 1000);
  const corpo = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600 }));
  const jwt = corpo + '.' + b64(crypto.createSign('RSA-SHA256').update(corpo).sign(sa.private_key));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + jwt });
  const d = await r.json();
  if (!d.access_token) throw falha(503, 'O Google recusou a conta de serviço do servidor do Muse.');
  TOK = { t: d.access_token, ate: Date.now() + (d.expires_in || 3600) * 1000 };
  return TOK.t;
}

/* ---------- Firestore (REST) ---------- */
const dec = v => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null
  : 'mapValue' in v ? decMapa(v.mapValue.fields) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'timestampValue' in v ? v.timestampValue : null;
const decMapa = f => { const o = {}; for (const k in (f || {})) o[k] = dec(f[k]); return o; };
const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: encMapa(v) } };
const encMapa = o => { const f = {}; for (const k in o) if (o[k] !== undefined) f[k] = enc(o[k]); return f; };
async function fs(caminho, opc) {
  const r = await fetch(FS + caminho, Object.assign({}, opc, { headers: Object.assign({ authorization: 'Bearer ' + await token(), 'content-type': 'application/json' }, (opc || {}).headers) }));
  if (r.status === 404) return null;
  const d = await r.json();
  if (!r.ok) throw falha(502, 'O banco de dados recusou o pedido.', d && d.error && d.error.message);
  return d;
}
async function lista(c) {
  const m = new Map; let pg = '';
  do {
    const d = await fs('/' + c + '?pageSize=300' + (pg ? '&pageToken=' + encodeURIComponent(pg) : ''));
    ((d && d.documents) || []).forEach(x => m.set(x.name.split('/').pop(), decMapa(x.fields)));
    pg = (d && d.nextPageToken) || '';
  } while (pg);
  return m;
}
const doc1 = async (c, id) => { const d = await fs('/' + c + '/' + encodeURIComponent(id)); return d ? decMapa(d.fields) : null; };
const grava = (c, id, o) => fs('/' + c + '/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ fields: encMapa(o) }) });
/* grava só alguns campos, sem tocar nos outros do documento */
const gravaCampos = (c, id, o) => fs('/' + c + '/' + encodeURIComponent(id) + '?' + Object.keys(o).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&'), { method: 'PATCH', body: JSON.stringify({ fields: encMapa(o) }) });

/* ---------- erros e resposta ---------- */
function falha(status, msg, detalhe) { const e = new Error(msg); e.status = status; if (detalhe) console.error(msg, detalhe); return e; }
const resp = (status, o) => ({ statusCode: status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }, body: JSON.stringify(o) });

/* ---------- quem está chamando ---------- */
const USO = new Map;
async function quemE(ev) {
  const h = ev.headers || {}, a = String(h.authorization || h.Authorization || '').match(/^Bearer\s+(\S{20,200})$/i);
  if (!a) throw falha(401, 'Envie a chave no cabeçalho Authorization: Bearer <chave>.');
  const id = crypto.createHash('sha256').update(a[1]).digest('hex');
  const k = await doc1('muse', id);
  if (!k || k.ativo === false || !(k.setor === 'adm' || SETORES[k.setor])) throw falha(401, 'Chave inválida ou apagada.');
  const agora = Date.now(), L = (USO.get(id) || []).filter(t => t > agora - 60000);
  if (L.length >= 60) throw falha(429, 'Muitos pedidos em um minuto. Espere um pouco.');
  L.push(agora); USO.set(id, L);
  return { id: id, nome: String(k.nome || ''), setor: k.setor, adm: k.setor === 'adm', lanca: k.lanca === true };
}

/* ---------- dados: banco + planilha de vendas, com a mesma conta da tela ---------- */
let MEM = null; const MES = new Map;
function nucleo() {
  return new Function('Base', 'const Date=class extends Base{constructor(...a){a.length?super(...a):super(Base.now()-108e5)}static now(){return Base.now()-108e5}};const document=null,SY=null;const RS=new Map;const chN=s=>String(s).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();' + NUCLEO +
    ';return{calc,resumo,vazio,linhasPlanilha,mesesLidos,HOJE,c2,sm,chN,mais,br,trocar,dados:()=>S}')(Date);
}
async function ponte(cfg, mes) {
  const c = MES.get(mes); if (c && c.ate > Date.now()) return c.d;
  if (!cfg || !cfg.url || !cfg.chave) throw falha(503, 'A Contabilidade ainda não está ligada à planilha de vendas (Ajustes).');
  const ctl = new AbortController, t = setTimeout(() => ctl.abort(), 8000);
  let d;
  try { d = await (await fetch(cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(cfg.chave) + '&modo=mes&mes=' + mes, { redirect: 'follow', signal: ctl.signal })).json(); }
  catch (e) { throw falha(503, 'A planilha de vendas está demorando para responder. Tente de novo em um minuto.'); }
  finally { clearTimeout(t); }
  if (!d || !d.ok || !Array.isArray(d.linhas)) throw falha(503, 'Não consegui ler a planilha de vendas: ' + ((d && d.erro) || 'resposta inesperada'));
  MES.set(mes, { d: d, ate: Date.now() + 180000 });
  return d;
}
async function carregar(fresco) {
  if (!fresco && MEM && MEM.ate > Date.now()) return MEM.N;
  const N = nucleo(), meses = N.mesesLidos();
  const nomes = ['cfg', 'dia', 'canc', 'prej', 'des', 'volta', 'rh', 'lotes', 'bloq', 'concl', 'fech'];
  const R = {}; (await Promise.all(nomes.map(lista))).forEach((m, i) => R[nomes[i]] = m);
  const g = id => R.cfg.get(id) || null, todos = c => [...R[c].keys()].sort().map(k => R[c].get(k)), n = N.vazio();
  if (g('geral')) Object.assign(n.cfg, g('geral')); if (g('adm')) Object.assign(n.cfg, g('adm'));
  for (const k of ['dia', 'concl', 'fech']) R[k].forEach((v, d) => n[k][d] = v);
  for (const k of ['canc', 'prej', 'des', 'volta', 'rh', 'bloq']) n[k] = todos(k);
  todos('lotes').forEach(x => { const r = Object.assign({}, x), t = r.set === 'ctrl' ? 'ctrl' : 'forn'; delete r.set; n.pos[t].push(r); });
  n.emi = N.linhasPlanilha(await Promise.all(meses.map(m => ponte(g('ponte'), m))), meses);
  N.trocar(n); N.meses = meses;
  MEM = { N: N, ate: Date.now() + 60000 };
  return N;
}

/* ---------- o que cada chave enxerga ---------- */
const dia_ = (N, v) => { const d = String(v || N.HOJE); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw falha(400, 'Data no formato aaaa-mm-dd.'); if (d > N.HOJE) throw falha(400, 'Esse dia ainda não chegou.'); if (d < N.meses[N.meses.length - 1] + '-01') throw falha(400, 'Só consigo consultar os últimos 4 meses.'); return d; };
const podeVer = (q, s) => q.adm || q.setor === s;
function setor_(N, q, s, d) {
  if (!SETORES[s]) throw falha(400, 'Setor inválido. Use: ' + Object.keys(SETORES).join(', ') + '.');
  if (!podeVer(q, s)) throw falha(403, 'Esta chave só enxerga o setor ' + SETORES[q.setor] + '.');
  const o = N.calc(d), S = N.dados(), sm = N.sm, r = { setor: s, nome: SETORES[s], dia: d, resultado_do_dia: o.ef[s], concluido_pelo_setor: !!o.cc[s], dia_fechado: !!(o.f || o.cc._f) };
  const porCia = L => { const m = {}; L.forEach(e => { const k = e.cia || 'Sem companhia', x = m[k] = m[k] || { emissoes: 0, pontos: 0, custo_sem_taxas: 0 }; x.emissoes++; x.pontos += e.pts; x.custo_sem_taxas = N.c2(x.custo_sem_taxas + e.cst); }); return m; };
  if (s === 'fin') Object.assign(r, { entrada: o.ent, saida: o.sai, entrada_explicada_pelos_setores: o.xE, saida_explicada_pelos_setores: o.xS, entrada_sem_explicacao: o.dE, saida_sem_explicacao: o.dS, caixa_ao_fim_do_dia: o.cx, explicacao_da_entrada: o.EX.e.map(x => ({ item: x[0], valor: x[1] })), explicacao_da_saida: o.EX.s.map(x => ({ item: x[0], valor: x[1] })) });
  if (s === 'pos') Object.assign(r, { casos_da_planilha: { total: o.plv, itens: o.pl.map(e => ({ localizador: e.loc, status: e.st, companhia: e.cia, conta_nossa: !!e.nos, fornecedor: e.nos ? '' : e.forn, venda: e.venda, resultado: e.lucro })) },
    cancelamentos_lancados: o.canc.map(c => ({ localizador: c.loc, quem_recebe: c.nome || '', valor_a_devolver: c.v || 0, motivo: c.mot || '' })), prejuizos_lancados: o.prej.map(x => ({ descricao: x.mot || '', localizador: x.loc || '', valor: x.v })), desagios_lancados: o.des.map(x => ({ localizador: x.loc || '', valor: x.v, motivo: x.mot || '' })), pontos_que_voltaram: sm(o.volta, v => v.p) });
  if (s === 'nos') Object.assign(r, { pontos_a_classificar: sm(o.novos, v => v.p), voltaram_ao_estoque_no_dia: o.vo, externos_em_aberto_total: o.exT, externos_em_aberto: o.exA.slice(0, 30).map(v => ({ fornecedor: v.forn, pontos: v.p, valor: v.v, localizador: v.loc || '', desde: v.dc })), pontos_nossos_usados_em_emissoes: porCia(o.un) });
  if (s === 'forn' || s === 'ctrl') {
    Object.assign(r, { valor_em_estoque: o[s].v, pontos_em_estoque: o[s].p, bloqueio_temporario_pontos: o[s].temp, perdido_no_dia: o[s].perm, lotes: S.pos[s].map(l => ({ companhia: l.cia, pontos: l.p, milheiro: l.m })), pontos_nossos_usados_em_emissoes: porCia(o.un.filter(e => /LATAM/.test(N.chN(e.cia)) === (s === 'ctrl'))) });
    if (s === 'forn') {
      const A = S.emi.filter(e => !e.nos && e.pl !== 'canc' && e.custo > 0 && e.data <= d && !(e.pg && e.pg <= d)), m = new Map;
      A.forEach(e => { const k = N.chN(e.forn) || 'SEM', x = m.get(k) || m.set(k, { fornecedor: e.forn || 'Sem fornecedor', emissoes: 0, valor: 0, desde: e.data }).get(k); x.emissoes++; x.valor = N.c2(x.valor + e.custo); if (e.data < x.desde) x.desde = e.data; });
      const X = o.emT.filter(e => !e.nos && e.pl !== 'canc' && e.custo > 0);
      r.fornecedores_externos = { emissoes_do_dia: X.length, custo_com_taxas_do_dia: sm(X, e => e.custo), pago_no_dia: sm(o.pgD, e => e.custo), sem_data_de_pagamento_ate_o_dia: o.apg, maiores_sem_data_de_pagamento: [...m.values()].sort((a, b) => b.valor - a.valor).slice(0, 20) };
    }
  }
  if (s === 'emi') Object.assign(r, { emissoes: o.emi.length, vendido: sm(o.emi, e => e.venda), custo: sm(o.emi, e => e.custo), lucros: o.lu, prejuizos: o.pj, recebido_de_clientes_no_dia: sm(o.recD, e => e.venda), pago_a_fornecedores_no_dia: sm(o.pgD, e => e.custo), a_receber_de_clientes: o.rec, fornecedores_sem_data_de_pagamento: o.apg });
  if (s === 'rh') Object.assign(r, { gastos_do_dia: o.rhT, gastos: o.rh.map(x => ({ descricao: x.desc, valor: x.v })) });
  return r;
}
function resumo_(N, q, d) {
  const o = N.calc(d);
  if (!q.adm) return { dia: d, setor: SETORES[q.setor], resultado_do_dia: o.ef[q.setor], concluido_pelo_setor: !!o.cc[q.setor], dia_fechado: !!(o.f || o.cc._f), aviso: 'Esta chave só enxerga o próprio setor.' };
  const set = {}; Object.keys(SETORES).forEach(k => set[SETORES[k]] = o.ef[k]);
  return { dia: d, resultado_do_dia: o.res, fechou_no: o.res >= 0 ? 'lucro' : 'prejuízo', dia_fechado: !!o.f, resultado_por_setor: set, entrada: o.ent, saida: o.sai, caixa: o.cx, estoque_de_pontos: o.es, caixa_mais_estoque: o.pat, emissoes: o.emi.length, a_receber_de_clientes: o.rec, fornecedores_sem_data_de_pagamento: o.apg, setores_que_ainda_nao_concluiram: Object.keys(SETORES).filter(k => !o.cc[k]).map(k => SETORES[k]) };
}
function periodo_(N, q, de, ate) {
  de = dia_(N, de); ate = dia_(N, ate || N.HOJE); if (de > ate) throw falha(400, 'O início vem antes do fim.');
  const dias = []; for (let d = de; d <= ate; d = N.mais(d, 1)) dias.push(d);
  if (dias.length > 124) throw falha(400, 'Período grande demais.');
  const L = dias.map(d => { const o = N.calc(d); return q.adm ? { dia: d, resultado: o.res, entrada: o.ent, saida: o.sai, fechado: !!o.f, ef: o.ef } : { dia: d, resultado: o.ef[q.setor] }; });
  const r = { de: de, ate: ate, dias: L.length, resultado_do_periodo: N.sm(L, x => x.resultado), dias_no_lucro: L.filter(x => x.resultado > 0).length, dias_no_prejuizo: L.filter(x => x.resultado < 0).length, melhor_dia: L.slice().sort((a, b) => b.resultado - a.resultado)[0], pior_dia: L.slice().sort((a, b) => a.resultado - b.resultado)[0] };
  if (q.adm) { r.entrada = N.sm(L, x => x.entrada); r.saida = N.sm(L, x => x.saida); r.resultado_por_setor = {}; Object.keys(SETORES).forEach(k => r.resultado_por_setor[SETORES[k]] = N.sm(L, x => x.ef[k])); }
  else r.setor = SETORES[q.setor];
  r.por_dia = L.map(x => ({ dia: x.dia, resultado: x.resultado }));
  ['melhor_dia', 'pior_dia'].forEach(k => { if (r[k]) r[k] = { dia: r[k].dia, resultado: r[k].resultado }; });
  return r;
}
function emissao_(N, q, texto) {
  if (!(q.adm || ['emi', 'fin', 'pos', 'forn'].includes(q.setor))) throw falha(403, 'Esta chave não consulta emissões.');
  const t = N.chN(String(texto || '')); if (t.length < 3) throw falha(400, 'Informe ao menos 3 letras: localizador, cliente ou fornecedor.');
  const L = N.dados().emi.filter(e => e.loc.includes(t) || N.chN(e.cli).includes(t) || N.chN(e.forn).includes(t));
  return { encontradas: L.length, mostrando: Math.min(L.length, 25), emissoes: L.slice(-25).reverse().map(e => ({ dia: e.data, localizador: e.loc, cliente: e.cli, fornecedor: e.nos ? 'conta nossa' : e.forn, companhia: e.cia, status: e.st, venda: e.venda, custo_com_taxas: e.custo, lucro: e.lucro, recebida_em: e.rec || '', fornecedor_pago_em: e.pg || '' })) };
}

/* ---------- lançamentos ---------- */
const novoId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
const valor_ = v => {
  let n = typeof v === 'number' ? v : NaN;
  if (typeof v === 'string') { let t = v.replace(/[^\d,.-]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); n = parseFloat(t); }
  n = Math.round(Math.abs(n) * 100) / 100;
  if (!(n > 0) || n > 5e7) throw falha(400, 'Informe um valor em reais maior que zero.');
  return n;
};
const texto_ = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max || 120);
async function lancar(N, q, p) {
  const quer = { entrada: 'fin', saida: 'fin', gasto: 'rh', prejuizo: 'pos', desagio: 'pos', cancelamento: 'pos' }[p.tipo];
  if (!quer) throw falha(400, 'Tipo inválido. Use: entrada, saida, gasto, prejuizo, desagio ou cancelamento.');
  if (!q.lanca) throw falha(403, 'Esta chave só consulta. Peça ao administrador uma chave que também lança.');
  if (!podeVer(q, quer)) throw falha(403, 'Esta chave só lança no setor ' + SETORES[q.setor] + '.');
  const d = dia_(N, p.dia), S = N.dados(), cc = S.concl[d] || {};
  if (S.fech[d] || cc._f) throw falha(409, 'O dia ' + N.br(d) + ' já foi fechado pelo administrador. Lançamento em dia fechado só pela tela, depois de reabrir.');
  if (S.cfg.desde && d < S.cfg.desde) throw falha(400, 'A Contabilidade começa em ' + N.br(S.cfg.desde) + '.');
  const por = 'Muse · ' + q.nome, em = new Date().toISOString();
  let feito;
  if (p.tipo === 'entrada' || p.tipo === 'saida') {
    const v = valor_(p.valor), k = p.tipo === 'entrada' ? 'e' : 's', antes = (S.dia[d] || {})[k];
    if (antes != null && antes !== v && p.substituir !== true) throw falha(409, 'Já existe ' + p.tipo + ' de R$ ' + antes.toFixed(2) + ' em ' + N.br(d) + '. Para trocar pelo valor novo, envie substituir=true.');
    const o = {}; o[k] = v; o.por = por; o.em = em;
    await gravaCampos('dia', d, o);
    feito = { tipo: p.tipo, dia: d, valor: v, substituiu: antes != null && antes !== v ? antes : undefined };
  } else if (p.tipo === 'gasto') {
    const id = novoId(), desc = texto_(p.descricao); if (!desc) throw falha(400, 'Descreva o gasto.');
    await grava('rh', id, { id: id, data: d, desc: desc, v: valor_(p.valor), ext: '', por: por, em: em });
    feito = { tipo: 'gasto', dia: d, descricao: desc, valor: valor_(p.valor), id: id };
  } else if (p.tipo === 'prejuizo' || p.tipo === 'desagio') {
    const id = novoId(), loc = texto_(p.localizador, 12).toUpperCase(), mot = texto_(p.motivo || p.descricao);
    if (p.tipo === 'desagio' && !loc) throw falha(400, 'Informe o localizador do deságio.');
    await grava(p.tipo === 'prejuizo' ? 'prej' : 'des', id, { id: id, data: d, loc: loc, v: valor_(p.valor), mot: mot || (p.tipo === 'prejuizo' ? 'Prejuízo' : ''), por: por, em: em });
    feito = { tipo: p.tipo, dia: d, localizador: loc, valor: valor_(p.valor), motivo: mot, id: id };
  } else {
    const id = novoId(), loc = texto_(p.localizador, 12).toUpperCase(), pts = Math.round(Math.abs(Number(p.pontos) || 0)), v = p.valor == null || p.valor === '' || Number(p.valor) === 0 ? 0 : valor_(p.valor);
    if (!loc) throw falha(400, 'Informe o localizador.');
    if (S.canc.some(c => c.loc === loc)) throw falha(409, 'O localizador ' + loc + ' já tem um cancelamento registrado. Alterar é pela tela.');
    if (!v && !pts) throw falha(400, 'Informe o valor a devolver ou os pontos que voltaram.');
    const cia = ['LATAM', 'Smiles', 'Azul'].find(c => c.toUpperCase() === texto_(p.companhia).toUpperCase()) || 'Outra';
    await grava('canc', id, { id: id, data: d, ext: '', loc: loc, nome: texto_(p.quem_recebe), v: v, mot: texto_(p.motivo) || 'sem motivo', por: por, em: em });
    if (pts) { const iv = novoId(); await grava('volta', iv, { id: iv, data: d, loc: loc, canc: id, cia: cia, p: pts, st: 'novo', por: por, em: em }); }
    feito = { tipo: 'cancelamento', dia: d, localizador: loc, valor_a_devolver: v, pontos_que_voltaram: pts, companhia: pts ? cia : undefined, id: id };
  }
  MEM = null;
  return { ok: true, gravado: feito, lancado_por: por };
}

/* ---------- manual que o Muse lê para montar o conector ---------- */
const AJUDA = {
  sistema: 'Contabilidade Milhas Plus',
  o_que_e: 'Resultado financeiro diário da empresa por setor. Valores em reais (número decimal). Datas no formato aaaa-mm-dd, no horário de Brasília.',
  autenticacao: 'Cabeçalho Authorization: Bearer <chave>. Cada pessoa tem a própria chave. A chave de um setor só enxerga e lança no próprio setor.',
  endereco: 'https://contabilidade.mpfinanceiro.com/api/muse',
  consultas_GET: {
    'acao=eu': 'Quem é o dono da chave, setor e se pode lançar.',
    'acao=resumo&dia=aaaa-mm-dd': 'Resultado do dia (sem dia = hoje). Administrador vê todos os setores, caixa e estoque.',
    'acao=periodo&de=aaaa-mm-dd&ate=aaaa-mm-dd': 'Resultado somado e por dia. Últimos 4 meses.',
    'acao=setor&setor=fin|pos|nos|forn|ctrl|emi|rh&dia=aaaa-mm-dd': 'Detalhe de um setor no dia.',
    'acao=emissao&texto=...': 'Busca emissões por localizador, cliente ou fornecedor (mínimo 3 letras).'
  },
  lancamentos_POST_json: {
    regra: 'Envie {"acao":"lancar","tipo":...}. Antes de enviar, mostre à pessoa o que será gravado e peça confirmação. Nada é apagado por aqui; correção e exclusão são pela tela do sistema.',
    entrada: '{"acao":"lancar","tipo":"entrada","dia":"aaaa-mm-dd","valor":1234.56} - total que entrou na conta no dia (um valor só por dia). Para trocar um valor já lançado: "substituir":true.',
    saida: '{"acao":"lancar","tipo":"saida","dia":"aaaa-mm-dd","valor":1234.56} - total que saiu da conta no dia.',
    gasto: '{"acao":"lancar","tipo":"gasto","dia":"aaaa-mm-dd","valor":300,"descricao":"Vale-refeição"} - gasto geral do RH.',
    prejuizo: '{"acao":"lancar","tipo":"prejuizo","dia":"aaaa-mm-dd","valor":150,"motivo":"...","localizador":"ABC123"} - localizador é opcional.',
    desagio: '{"acao":"lancar","tipo":"desagio","dia":"aaaa-mm-dd","valor":40,"localizador":"ABC123","motivo":"..."}',
    cancelamento: '{"acao":"lancar","tipo":"cancelamento","dia":"aaaa-mm-dd","localizador":"ABC123","quem_recebe":"Maria","valor":600,"pontos":20000,"companhia":"LATAM|Smiles|Azul|Outra","motivo":"..."} - valor a devolver e/ou pontos que voltaram.'
  },
  erros: 'Resposta {"ok":false,"erro":"..."} em português, pronta para mostrar à pessoa. 401 chave inválida, 403 fora do setor da chave, 409 dia fechado ou lançamento repetido, 503 planilha ou servidor indisponível.'
};

/* ---------- entrada ---------- */
exports.handler = async function (ev) {
  try {
    const qs = ev.queryStringParameters || {};
    let corpo = {};
    if (ev.httpMethod === 'POST') { try { corpo = JSON.parse((ev.isBase64Encoded ? Buffer.from(ev.body || '', 'base64').toString() : ev.body) || '{}') || {}; } catch (e) { throw falha(400, 'O corpo precisa ser JSON.'); } }
    else if (ev.httpMethod !== 'GET') throw falha(405, 'Use GET para consultar e POST para lançar.');
    const acao = String((ev.httpMethod === 'POST' ? corpo.acao : qs.acao) || 'ajuda');
    if (acao === 'ajuda') return resp(200, Object.assign({ ok: true }, AJUDA));
    const q = await quemE(ev);
    if (acao === 'eu') return resp(200, { ok: true, nome: q.nome, enxerga: q.adm ? 'Tudo (administrador)' : SETORES[q.setor], pode_lancar: q.lanca });
    if (ev.httpMethod === 'POST') {
      if (acao !== 'lancar') throw falha(400, 'Por POST só existe acao=lancar.');
      return resp(200, await lancar(await carregar(true), q, corpo));
    }
    const N = await carregar(false);
    if (acao === 'resumo') return resp(200, Object.assign({ ok: true }, resumo_(N, q, dia_(N, qs.dia))));
    if (acao === 'periodo') return resp(200, Object.assign({ ok: true }, periodo_(N, q, qs.de, qs.ate)));
    if (acao === 'setor') return resp(200, Object.assign({ ok: true }, setor_(N, q, String(qs.setor || q.setor), dia_(N, qs.dia))));
    if (acao === 'emissao') return resp(200, Object.assign({ ok: true }, emissao_(N, q, qs.texto)));
    throw falha(400, 'Ação desconhecida. Veja acao=ajuda.');
  } catch (e) {
    if (!e.status) console.error(e);
    return resp(e.status || 500, { ok: false, erro: e.status ? e.message : 'Erro interno no servidor do Muse.' });
  }
};
exports._teste = { zera: () => { MEM = null; MES.clear(); TOK = null; USO.clear(); } };
