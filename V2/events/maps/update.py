#!/usr/bin/env python3
"""Add reviewed map locations/countries; never infer coordinates from a place name.

Uses the pinned public-domain Natural Earth 50m source and GeoNames country dumps.
A geographic reviewer selects the GeoNames ID first, verifying it matches the event's
city/venue. Run --check after weekly calendar updates. No network use for --check.
"""
import argparse
import io
import json
import math
from pathlib import Path
import urllib.request
import zipfile

BASE = Path(__file__).resolve().parent
DATA = BASE / "map-data.json"
EVENTS = BASE.parent / "events.json"

def unwrap(lon, center):
    return center + (lon - center + 180) % 360 - 180

def area(points):
    return abs(sum(a[0]*b[1] - b[0]*a[1] for a,b in zip(points, points[1:] + points[:1]))) / 2

def distance(point, a, b):
    dx,dy = b[0]-a[0], b[1]-a[1]
    den = dx*dx+dy*dy
    if not den:
        return math.hypot(point[0]-a[0], point[1]-a[1])
    t = max(0,min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/den))
    return math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy)

def simplify(points, epsilon=.42):
    if len(points)<3:
        return points
    i,d = max(((i,distance(p,points[0],points[-1])) for i,p in enumerate(points[1:-1],1)),key=lambda t:t[1])
    return simplify(points[:i+1],epsilon)[:-1]+simplify(points[i:],epsilon) if d>epsilon else [points[0],points[-1]]

def download(url):
    with urllib.request.urlopen(url,timeout=90) as response:
        return response.read()

def project(lon,lat,projection):
    center,cos,scale,dx,dy=projection
    return round(unwrap(lon,center)*cos*scale+dx,2), round(-lat*scale+dy,2)

def build_country(world, code):
    matches=[f for f in world["features"] if f["properties"]["ISO_A2"]==code]
    if not matches:
        matches=[f for f in world["features"] if f["properties"]["ISO_A2_EH"]==code]
    if not matches:
        raise ValueError(f"No Natural Earth country geometry for {code}")
    feature=matches[0]
    geom=feature["geometry"]
    polygons=geom["coordinates"] if geom["type"]=="MultiPolygon" else [geom["coordinates"]]
    result={}
    # Distant overseas territories otherwise compress the illustrated mainland to a speck.
    # These are geographic display scopes, not changes to country/territory status.
    scopes = {
        "FR":("Metropolitan France",-12,15,39,53,0),
        "NL":("European Netherlands",2,8,50,54,5),
        "NZ":("New Zealand main archipelago",160,190,-54,-32,173),
        "AU":("Mainland Australia and Tasmania",110,156,-45,-9,133),
        "CL":("Continental Chile",-80,-65,-57,-16,-72),
        "ZA":("Mainland South Africa",15,34,-36.5,-21,25),
        "NO":("Mainland Norway",3,33,57,72,17),
    }
    if code in scopes:
        label,xmin,xmax,ymin,ymax,centre=scopes[code]
        polygons=[p for p in polygons if all(xmin < unwrap(x,centre) < xmax and ymin < y < ymax for x,y,*_ in p[0])]
        result["scope"]=label
    largest=max(polygons,key=lambda p:area(p[0]))
    center=math.degrees(math.atan2(sum(math.sin(math.radians(p[0])) for p in largest[0]),sum(math.cos(math.radians(p[0])) for p in largest[0])))
    pts=[(unwrap(x,center),y) for p in polygons for ring in p for x,y,*_ in ring]
    xmin,xmax=min(p[0] for p in pts),max(p[0] for p in pts)
    ymin,ymax=min(p[1] for p in pts),max(p[1] for p in pts)
    cos=max(.2,math.cos(math.radians((ymin+ymax)/2)))
    scale=min(216/((xmax-xmin)*cos),146/(ymax-ymin))
    dx=120-(xmin+xmax)*cos*scale/2
    dy=104+(ymin+ymax)*scale/2
    projection=[center,cos,scale,dx,dy]
    paths=[]
    for p in polygons:
        for ring in p:
            xy=[(unwrap(x,center)*cos*scale+dx, -y*scale+dy) for x,y,*_ in ring]
            if area(xy)<.7:
                continue
            simple=simplify(xy)
            if len(simple)>=4:
                paths.append("M"+"L".join(f"{x:.1f} {y:.1f}" for x,y in simple[:-1])+"Z")
    return {**result,"name":feature["properties"]["NAME_EN"] or feature["properties"]["ADMIN"],"path":"".join(paths),"projection":projection,"bbox":[xmin,xmax,ymin,ymax]}

def geonames_entry(code, geonames_id):
    # Country data extraction chosen on purpose, not the worldwide dump.
    archive=zipfile.ZipFile(io.BytesIO(download(f"https://download.geonames.org/export/dump/{code}.zip")))
    with archive.open(code+".txt") as rows:
        for line in rows:
            p=line.decode("utf-8").rstrip("\n").split("\t")
            if p[0]==geonames_id and p[8]==code and p[6] in ("P","A"):
                return {"lat":float(p[4]),"lon":float(p[5]),"geonamesId":p[0],"name":p[1]}
    raise ValueError("Verified city/municipality ID not found in country dump")

def check(data):
    events=json.loads(EVENTS.read_text())
    missing_countries=sorted({e["country"] for e in events if e["country"] not in data["countries"]})
    missing_cities=sorted({(e["country"],e.get("city") or "(unconfirmed)") for e in events if not e.get("city") or e["city"] not in data["cities"].get(e["country"],{})})
    missing_events=sum(1 for e in events if e["country"] not in data["countries"] or e.get("city") not in data["cities"].get(e["country"],{}))
    print(f"{len(events)-missing_events}/{len(events)} event locations mapped.")
    for code in missing_countries: print("No map:",code)
    for code,city in missing_cities: print("No verified pin:",code,city)
    return not missing_countries and not missing_cities

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true",help="Report any locations needing review (offline).")
    parser.add_argument("--country",action="append",default=[],metavar="ISO2",help="Add a country outline from the pinned geometry.")
    parser.add_argument("--add",action="append",nargs=3,metavar=("ISO2","CITY_LABEL","GEONAMES_ID"),default=[],help="Add a manually reviewed GeoNames city ID.")
    args=parser.parse_args()
    data=json.loads(DATA.read_text())
    world=None
    for code in set(args.country+[x[0] for x in args.add]):
        if not (len(code)==2 and code.isascii() and code.isalpha() and code.isupper()):
            parser.error("Use an uppercase ISO2 code.")
        if code not in data["countries"]:
            if world is None:
                world=json.loads(download(data["sources"]["boundaries"]))
            data["countries"][code]=build_country(world,code)
    for code, city, geonames_id in args.add:
        if not city.strip() or not geonames_id.isdigit():
            parser.error("A city label and explicit verified numeric GeoNames ID are required.")
        entry=geonames_entry(code,geonames_id)
        country=data["countries"][code]
        x,y=project(entry["lon"],entry["lat"],country["projection"])
        if not (0<=x<=240 and 10<=y<=200):
            raise ValueError(f"{city} is outside the illustrated map scope for {code}. Leave it unpinned until the correct scope is reviewed.")
        data["cities"].setdefault(code,{})[city]={**entry,"x":x,"y":y}
        print(f"Added {city} ({code}) as {entry['name']}, GeoNames {geonames_id}.")
    if args.country or args.add:
        # File is only written on explicit add operations after all requested changes validate.
        DATA.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
    raise SystemExit(0 if check(data) else 1)

if __name__=="__main__":
    main()
