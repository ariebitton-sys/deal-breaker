# Three more counties: how complete the state's sales are, and which public map layers hold facts about houses.
# Prints counts and field names only: no addresses, no owners.
import urllib.request, zipfile, io, csv, collections, re, json, time, concurrent.futures as cf
csv.field_size_limit(10**9)
p=lambda *a: print('[OUT]',*a,flush=True)
UA={'User-Agent':'Mozilla/5.0 (weekly sales data for deal-breaker)'}
def get(u,t=60,n=3):
    for k in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=t).read()
        except Exception as e: err=e; time.sleep(2)
    raise err
def J(u,t=45):
    try: return json.loads(get(u,t,2))
    except Exception as e: return {'error':str(e)[:100]}
W=re.compile(r'YEAR_?B|YR_?B|BUILT|STOR(Y|IES)|BASEM|BSMT|GARAGE|BEDR|BATH|DWELL|LIV|SQ_?FT|SQUARE|FINISH|GLA|HEATED',re.I)
def scan(R,folders=None,skip=('NonPublic','Highway','ImageServices','Locators','POSSE','Utilities')):
    root=J(R+'?f=json'); p('##',R,root.get('error'),root.get('folders'))
    sv=[(s['name'],s['type']) for s in root.get('services',[])]
    for f in root.get('folders') or []:
        if f in skip: continue
        j=J(R+'/'+f+'?f=json'); sv+=[(s['name'],s['type']) for s in j.get('services',[])]
        if j.get('error'): p('  folder',f,j['error'])
    sv=[s for s in sv if s[1] in('MapServer','FeatureServer')]
    names=sorted({n for n,t in sv}); p('  services',len(names),names[:150])
    def lay(x):
        j=J(f'{R}/{x[0]}/{x[1]}/layers?f=json'); out=[]
        for l in (j.get('layers') or [])+(j.get('tables') or []):
            f=[q['name'] for q in l.get('fields') or [] if W.search(q['name'])]
            if f or re.search('pond|lake|water ?bod|hydro|subdiv',l['name'],re.I): out.append((x[0]+'/'+x[1],l['id'],l['name'],l.get('type'),f[:16]))
        if j.get('error'): out.append((x[0],x[1],'ERR',str(j['error'])[:80]))
        return out
    seen=set()
    with cf.ThreadPoolExecutor(5) as ex:
        for r in ex.map(lay,sv):
            for q in r:
                k=str(q[2:])
                if k not in seen: seen.add(k); p('  ',*q)
def sales():
    for y in (2026,2025):
        z=zipfile.ZipFile(io.BytesIO(get(f'https://www.stats.indiana.edu/sdfdata/SDF_{y}.zip',600)))
        def rows(n):
            h=z.open(n).read(4); enc='utf-16' if h[:2] in (b'\xff\xfe',b'\xfe\xff') else 'utf-8-sig'
            return csv.DictReader(io.TextIOWrapper(z.open(n),encoding=enc,errors='replace',newline=''),delimiter='\t')
        cl={}
        for r in rows('SALEPARCEL.txt'):
            if r['SDF_ID'][:4] in('C29-','C32-','C41-'): cl[r['SDF_ID']]=(r['P2_6_Prop_Class_Code'],bool(r['A1_Subdiv_Name'].strip()),len(re.sub(r'\D','',r['P2_1_Parcel_Num_Verified'] or r['A1_Parcel_Number'])))
        m=collections.defaultdict(collections.Counter); ok=collections.defaultdict(collections.Counter)
        for r in rows('SALEDISC.txt'):
            c=r['County_ID'].zfill(2)
            if c in('29','32','41'):
                k=(r['C7_Conveyance_Date'] or r['P2_13_Date_Sale'])[:7]; m[c][k]+=1; q=cl.get(r['SDF_ID'],('','',0))
                if q[0][:2]=='51' and r['P2_16_Valid_Trending']=='Y': ok[c][k]+=1; ok[c]['sub']+=q[1]; ok[c]['pin18']+=q[2]==18; ok[c]['all']+=1; ok[c]['dom']+=float(r['C8_Market_Days'] or 0)>0
        for c in m: p(y,c,'all',{k:v for k,v in sorted(m[c].items()) if k[:4]==str(y)}); p('   houses',{k:v for k,v in sorted(ok[c].items()) if k[:4]==str(y) or k in('sub','pin18','all','dom')})
def part(f,*a):
    try: f(*a)
    except Exception as e: p('ERROR',f.__name__,a,str(e)[:200])
part(scan,'https://gis1.hamiltoncounty.in.gov/arcgis/rest/services')
part(scan,'https://services2.arcgis.com/Y0fDSibEfxdu2Ya6/ArcGIS/rest/services')
for u in ('https://gis.co.johnson.in.us/arcgis/rest/services','https://gis.johnsoncounty.in.gov/arcgis/rest/services','https://gis.greenwood.in.gov/arcgis/rest/services','https://gis.co.hendricks.in.us/arcgis/rest/services','https://gis.hendrickscounty.in.gov/arcgis/rest/services','https://gis.townofbargersville.org/arcgis/rest/services'): part(scan,u)
part(sales)
