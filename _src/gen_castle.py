import re
src=open('/home/claude/nill/_src/castle_src.html').read()
cred_css=".credit{position:fixed;left:12px;bottom:10px;z-index:5;font-size:12px;font-weight:700;color:#e8dcc0;background:rgba(0,0,0,.45);padding:5px 10px;border-radius:10px;direction:rtl;pointer-events:none}.credit b{color:var(--gold)}"
cfgs={'family':dict(GRP='العائلة',BG='bg-night.jpg',BGPOS='74% 30%',TOPIC='family-castle-fuad-v1/',PREF='famcastle_',SND='fam_snd',CREDITCSS='',CREDIT='<script src="voice.js?v=3"></script>'),
 'sahm':dict(GRP='سهم',BG='bg.jpg',BGPOS='center 30%',TOPIC='sahm-castle-fuad-v1/',PREF='sahmcastle_',SND='sahm_snd',CREDITCSS=cred_css,CREDIT='<div class="credit">إنشاء وتطوير: <b>ALZAEEM</b> · 5617052</div>')}
for d,c in cfgs.items():
  s=src
  for k,v in c.items(): s=s.replace('%'+k+'%',v)
  left=re.findall(r'%[A-Z]+%',s); assert not left,left
  open(f'/home/claude/nill/{d}/castle.html','w').write(s)
print('gen ok')
