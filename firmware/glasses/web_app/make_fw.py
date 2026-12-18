# 改完 web_app/index.html 后运行:  python make_fw.py
# 把网页塞回 ../glasses_firmware.ino 里（只替换 R"WEBAPP( ... )WEBAPP" 中间那段）
import os
here=os.path.dirname(os.path.abspath(__file__))
ino=os.path.join(here,'..','glasses_firmware.ino')
html=open(os.path.join(here,'index.html'),encoding='utf-8').read()
assert ')WEBAPP"' not in html
s=open(ino,encoding='utf-8').read()
a=s.index('R"WEBAPP(')+len('R"WEBAPP(');b=s.index(')WEBAPP"')
open(ino,'w',encoding='utf-8',newline='\n').write(s[:a]+html+s[b:])
print('ok, html bytes:',len(html.encode()))
