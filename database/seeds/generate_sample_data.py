#!/usr/bin/env python3
"""Generates database/seeds/sample_data.sql (deterministic, repeatable).
All players, results and scores are FICTIONAL demonstration data. Teams and venues use real names."""
import random, datetime as dt

rng = random.Random(2026)
used_names = set()

FIRST = {
 'IN': "Aarav Vihaan Rohan Karthik Arjun Siddharth Rahul Dev Nikhil Manav Harsh Kabir Yash Ishaan Tarun Varun Pranav Ritvik Samar Aditya Kunal Mohit Naveen Parth Sandeep Tejas Uday Vivek Zubin".split(),
 'AU': "Jack Liam Ethan Mitchell Cameron Riley Hayden Callum Brodie Lachlan Tom Josh Nathan Aaron Blake Declan Flynn Hamish Jarrod Kane".split(),
 'ENG': "Oliver Harry George Charlie Jacob Alfie Freddie Oscar Reuben Toby Sam Ollie Archie Callum Dominic Edwin Jasper Rory Theo Wilf".split(),
 'ZA': "Thabo Pieter Kagiso Johan Sipho Dewald Ruan Tshepo Wian Lungi Jandré".split(),
 'NZ': "Tane Rhys Hemi Finn Wiremu Cole Mason Kieran".split(),
 'WI': "Jerome Kemar Andre Shai Rovman Devon Akeal Odean".split(),
 'LK': "Dilshan Kasun Lahiru Pathum Wanindu Charith Maheesh".split(),
 'PK': "Hamza Imran Salman Faizan Shahid Waqar Danish Bilal".split(),
}
LAST = {
 'IN': "Menon Kulkarni Rao Iyer Nair Sharma Bhatt Chauhan Deshmukh Pillai Reddy Verma Joshi Kapoor Malhotra Naidu Patel Rathore Sethi Thakur Bhargava Gokhale Hegde Mehra Prabhu Saxena Tandon Vaidya".split(),
 'AU': "Whitfield Hargreaves Mackenzie Thornbury Carmichael Sullivan Donovan Prescott Ferguson Gallagher Holloway Kingsley Langford Marlow Pritchard Quinlan Rutherford Stanton".split(),
 'ENG': "Ashworth Pemberton Hartley Fairfax Winterbourne Redmond Haywood Kettleborough Langley Stratton Thackeray Whitcombe Aldridge Beresford Cranleigh Draycott Ellerby".split(),
 'ZA': "van Wyk Mokoena Botha Nkosi Steyn Jordaan Mabaso Pretorius Venter Dlamini".split(),
 'NZ': "Tuhoe Ridgeway Pomare Hartnell Sinclair Mahuta Gillanders".split(),
 'WI': "Brathwaite Cottrell Greaves Hosein Lashley Mottley Nurse Rampersad".split(),
 'LK': "Wickramasinghe Jayawardena Fernando Gunaratne Peiris Senanayake Kodituwakku".split(),
 'PK': "Qureshi Chaudhry Siddiqui Rizvi Abbasi Mirza Hashmi Yousafzai".split(),
}
COUNTRIES = [('India','IN'),('Australia','AU'),('England','ENG'),('Pakistan','PK'),('South Africa','ZA'),
             ('New Zealand','NZ'),('Sri Lanka','LK'),('West Indies','WI'),('Bangladesh','BD'),('Afghanistan','AF')]
BOWL_STYLES = ['Right-arm fast','Right-arm fast-medium','Right-arm medium','Right-arm offbreak','Right-arm legbreak',
               'Left-arm fast','Left-arm medium','Left-arm orthodox']

class P:  # player
    def __init__(s, code, name, dob, cc, role, bat, bowl):
        s.code, s.name, s.dob, s.cc, s.role, s.bat, s.bowl = code, name, dob, cc, role, bat, bowl

def new_player(code, cc, role):
    while True:
        n = f"{rng.choice(FIRST[cc])} {rng.choice(LAST[cc])}"
        if n not in used_names:
            used_names.add(n); break
    dob = dt.date(rng.randint(1988, 2004), rng.randint(1, 12), rng.randint(1, 28))
    bat = rng.choice(['Right-hand bat'] * 3 + ['Left-hand bat'])
    bowl = rng.choice(BOWL_STYLES) if role in ('Bowler', 'All-rounder') else None
    return P(code, n, dob, cc, role, bat, bowl)

ROLE_ORDER = {'Batter': 0, 'Wicketkeeper': 1, 'All-rounder': 2, 'Bowler': 3}
TEMPLATE = {'Batter': 3, 'Wicketkeeper': 1, 'All-rounder': 2, 'Bowler': 5}
SLOT_ROLES = ['Batter']*3 + ['Wicketkeeper'] + ['All-rounder']*2 + ['Bowler']*5

players = []       # all players
squads = {}        # team name -> list of 11 P in batting order

def national(team, cc, prefix):
    sq = [new_player(f"{prefix}{i+1:02d}", cc, r) for i, r in enumerate(SLOT_ROLES)]
    players.extend(sq); squads[team] = sq

def club(team, prefix, borrowed, pool_ccs):
    need = dict(TEMPLATE)
    for b in borrowed: need[b.role] -= 1
    assert all(v >= 0 for v in need.values()), (team, need)
    roles = [r for r, c in need.items() for _ in range(c)]
    new = []
    for i, r in enumerate(roles):
        cc = rng.choice(pool_ccs)
        new.append(new_player(f"{prefix}{i+1:02d}", cc, r))
    players.extend(new)
    sq = sorted(borrowed + new, key=lambda p: ROLE_ORDER[p.role])
    squads[team] = sq

national('India', 'IN', 'IND'); national('Australia', 'AU', 'AUS'); national('England', 'ENG', 'ENG')
IND, AUS, ENG = squads['India'], squads['Australia'], squads['England']
IN_POOL = ['IN']*7 + ['ZA', 'NZ', 'WI', 'LK', 'AU', 'ENG']
club('Mumbai Mariners', 'MUM', [IND[0], IND[3], IND[5], IND[8]], IN_POOL)
club('Chennai Chargers', 'CHE', [AUS[1], AUS[3], AUS[4], AUS[7]], IN_POOL)
club('Bengaluru Blaze', 'BLR', [ENG[0], ENG[3], ENG[5], ENG[9]], IN_POOL)
club('Delhi Dynamos', 'DEL', [IND[1], IND[4], IND[7], IND[10]], IN_POOL)
club('Mumbai (Domestic)', 'MUD', [IND[2], IND[6]], ['IN'])
club('Karnataka (Domestic)', 'KAD', [IND[4], IND[10]], ['IN'])

TEAMS = [  # name, type, country, short
 ('India','International','India','IND'), ('Australia','International','Australia','AUS'), ('England','International','England','ENG'),
 ('Mumbai Mariners','Franchise','India','MUM'), ('Chennai Chargers','Franchise','India','CHE'),
 ('Bengaluru Blaze','Franchise','India','BLR'), ('Delhi Dynamos','Franchise','India','DEL'),
 ('Mumbai (Domestic)','Domestic','India','MUM-D'), ('Karnataka (Domestic)','Domestic','India','KAR-D')]
TEAM_TYPE = {t[0]: t[1] for t in TEAMS}
CC_NAME = {'IN':'India','AU':'Australia','ENG':'England','PK':'Pakistan','ZA':'South Africa','NZ':'New Zealand','LK':'Sri Lanka','WI':'West Indies','BD':'Bangladesh','AF':'Afghanistan'}

VENUES = [
 ('Wankhede Stadium','Mumbai','India',33108,1974), ('Eden Gardens','Kolkata','India',68000,1864),
 ('Narendra Modi Stadium','Ahmedabad','India',132000,1983), ('M. A. Chidambaram Stadium','Chennai','India',50000,1916),
 ('Melbourne Cricket Ground','Melbourne','Australia',100024,1853), ("Lord's Cricket Ground",'London','England',31100,1814),
 ('Gaddafi Stadium','Lahore','Pakistan',34000,1959), ('Newlands','Cape Town','South Africa',25000,1888)]
FORMATS = [('Test','Five-day international format',None,4), ('ODI','One Day International',50,2), ('T20I','Twenty20 International',20,2),
           ('First Class','Multi-day domestic format',None,4), ('List A','Limited-overs domestic format',50,2), ('T20','Domestic and franchise Twenty20',20,2)]

TOURS = [  # name, type, format, country, season, status, start, end, description
 ('CricketVerse Demo T20I Series','International','T20I',None,'2026','Ongoing','2026-02-01','2026-02-28','Demonstration T20 International series (fictional results).'),
 ('CricketVerse Demo ODI Series','International','ODI',None,'2026','Completed','2026-03-01','2026-03-31','Demonstration ODI series (fictional results).'),
 ('CricketVerse Demo Premier League','Franchise','T20','India','2026','Ongoing','2026-04-01','2026-12-31','Demonstration franchise league with fictional franchises.'),
 ('CricketVerse Demo Domestic T20 Cup','Domestic','T20','India','2025-26','Completed','2026-01-10','2026-01-31','Demonstration domestic cup (fictional results).'),
 ('CricketVerse Demo Test Series','International','Test',None,'2027','Scheduled','2027-01-10','2027-02-20','Demonstration Test series (scheduled).')]

TODAY = 'today'
# key, tournament, season, match no, format, date, status, venue, [team1, team2], toss team, toss decision, play? (None/full/partial)
MATCHES = [
 ('T1','CricketVerse Demo T20I Series','2026',1,'T20I','2026-02-10','Completed','Wankhede Stadium',['India','Australia'],'Australia','field','full'),
 ('T2','CricketVerse Demo T20I Series','2026',2,'T20I','2026-02-13','Completed','Melbourne Cricket Ground',['Australia','England'],'England','bat','full'),
 ('T3','CricketVerse Demo T20I Series','2026',3,'T20I','2026-02-16','Completed',"Lord's Cricket Ground",['England','India'],'India','field','full'),
 ('O1','CricketVerse Demo ODI Series','2026',1,'ODI','2026-03-05','Completed','Eden Gardens',['India','England'],'India','bat','full'),
 ('P1','CricketVerse Demo Premier League','2026',1,'T20','2026-04-02','Completed','Wankhede Stadium',['Mumbai Mariners','Chennai Chargers'],'Chennai Chargers','field','full'),
 ('P2','CricketVerse Demo Premier League','2026',2,'T20','2026-04-04','Completed','Narendra Modi Stadium',['Bengaluru Blaze','Delhi Dynamos'],'Bengaluru Blaze','bat','full'),
 ('P3','CricketVerse Demo Premier League','2026',3,'T20','2026-04-07','Completed','M. A. Chidambaram Stadium',['Chennai Chargers','Bengaluru Blaze'],'Chennai Chargers','bat','full'),
 ('P4','CricketVerse Demo Premier League','2026',4,'T20','2026-04-09','Completed','Eden Gardens',['Delhi Dynamos','Mumbai Mariners'],'Mumbai Mariners','field','full'),
 ('P5','CricketVerse Demo Premier League','2026',5,'T20',TODAY,'Live','Wankhede Stadium',['Mumbai Mariners','Bengaluru Blaze'],'Bengaluru Blaze','field','partial'),
 ('P6','CricketVerse Demo Premier League','2026',6,'T20','today+3','Scheduled','M. A. Chidambaram Stadium',['Chennai Chargers','Delhi Dynamos'],None,None,None),
 ('D1','CricketVerse Demo Domestic T20 Cup','2025-26',1,'T20','2026-01-20','Completed','Wankhede Stadium',['Mumbai (Domestic)','Karnataka (Domestic)'],'Karnataka (Domestic)','field','full'),
 ('X1','CricketVerse Demo Test Series','2027',1,'Test','2027-01-14','Scheduled','Narendra Modi Stadium',['India','Australia'],None,None,None),
]

PROBS = {
 'T20': dict(w=[('dot',.30),('1',.30),('2',.08),('3',.01),('4',.12),('6',.07),('wd',.04),('nb',.015),('bye',.008),('lb',.015),('wkt',.045)]),
 'ODI': dict(w=[('dot',.45),('1',.33),('2',.06),('3',.01),('4',.07),('6',.022),('wd',.03),('nb',.008),('bye',.006),('lb',.012),('wkt',.032)]),
}
DISM = [('bowled',.25),('caught',.42),('lbw',.12),('run out',.10),('stumped',.07),('caught and bowled',.04)]

def pick(pairs, aggr=1.0):
    names = [n for n, _ in pairs]
    ws = []
    for n, w in pairs:
        if n in ('4', '6'): w *= aggr
        ws.append(w)
    return rng.choices(names, ws)[0]

def simulate(bat, bowl, fmt, target=None, stop_legal=None, aggr=1.0):
    maxo = 50 if fmt == 'ODI' else 20
    cap = maxo // 5
    pool = bowl[4:11]
    bowlers = rng.sample(pool, 5)
    keeper = next(p for p in bowl if p.role == 'Wicketkeeper')
    s, n, nxt = bat[0], bat[1], 2
    wk = tot = legal = seq = 0
    rows = []
    prob = PROBS['ODI' if fmt == 'ODI' else 'T20']['w']
    while legal < maxo * 6 and wk < 10:
        b = bowlers[(legal // 6) % 5]
        o = pick(prob, aggr)
        over, ball = legal // 6, legal % 6 + 1
        row = dict(ov=over, bl=ball, legal=True, s=s, n=n, b=b, br=0, er=0, et=None, bd=False, w=False, d=None, dt=None, f=None)
        ran = 0
        if o == 'dot': pass
        elif o in ('1', '2', '3'): row['br'] = int(o); ran = int(o)
        elif o == '4': row['br'] = 4; row['bd'] = True
        elif o == '6': row['br'] = 6; row['bd'] = True
        elif o == 'wd':
            row.update(legal=False, et='wide', er=rng.choice([1]*8 + [2, 5])); ran = row['er'] - 1 if row['er'] != 5 else 0
        elif o == 'nb':
            br = rng.choice([0, 0, 1, 1, 2, 4, 6]); row.update(legal=False, et='noball', er=1, br=br, bd=br in (4, 6)); ran = 0 if row['bd'] else br
        elif o in ('bye', 'lb'):
            er = rng.choice([1, 1, 2, 4]); row.update(et='bye' if o == 'bye' else 'legbye', er=er); ran = 0 if er == 4 else er
        elif o == 'wkt':
            dt_ = pick(DISM)
            row['w'] = True; row['dt'] = dt_; row['d'] = s
            if dt_ == 'run out':
                row['br'] = rng.choice([0, 1]); ran = row['br']
                if rng.random() < .5: row['d'] = n
                row['f'] = rng.choice([p for p in bowl if p is not b]) if rng.random() < .7 else None
            elif dt_ == 'caught': row['f'] = rng.choice([p for p in bowl if p is not b])
            elif dt_ == 'stumped': row['f'] = keeper
        seq += 1; row['seq'] = seq
        total = row['br'] + row['er']
        tot += total
        if row['legal']: legal += 1
        if row['w']: wk += 1
        rows.append(row)
        # strike state
        if ran % 2 == 1: s, n = n, s
        if row['legal'] and legal % 6 == 0: s, n = n, s
        if row['w']:
            new = bat[nxt] if nxt < 11 else None
            if row['d'] is s: s = new
            elif row['d'] is n: n = new
            nxt += 1
        if target is not None and tot > target: break
        if stop_legal is not None and legal >= stop_legal and row['legal']: break
    return rows, tot, wk, legal

def esc(x): return x.replace("'", "''")
def lit(v):
    if v is None: return 'NULL'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return str(v)
    return "'" + esc(str(v)) + "'"

out = []
A = out.append
A("-- CricketVerse sample data (repeatable). Generated by generate_sample_data.py")
A("-- ALL PLAYERS, RESULTS AND SCORES BELOW ARE FICTIONAL DEMONSTRATION DATA.")
A("-- Run in the Supabase SQL editor AFTER migrations 001-005. Re-running will not create duplicates.\n")
A("insert into public.countries (country_name, country_code) values\n" + ",\n".join(f"  ({lit(n)}, {lit(c)})" for n, c in COUNTRIES) + "\non conflict do nothing;\n")
A("insert into public.cricket_formats (format_name, description, max_overs, max_innings) values\n" + ",\n".join(f"  ({lit(a)}, {lit(b)}, {lit(c)}, {d})" for a, b, c, d in FORMATS) + "\non conflict (format_name) do nothing;\n")
A("insert into public.venues (venue_name, city, country_id, capacity, established_year)\nselect v.vn, v.city, c.country_id, v.cap, v.yr from (values\n" +
  ",\n".join(f"  ({lit(a)}, {lit(b)}, {lit(c)}, {d}, {e})" for a, b, c, d, e in VENUES) +
  "\n) as v(vn, city, cn, cap, yr) join public.countries c on c.country_name = v.cn\non conflict (venue_name, city) do nothing;\n")
A("insert into public.teams (team_name, team_type, country_id, short_name)\nselect t.tn, t.tt, c.country_id, t.sn from (values\n" +
  ",\n".join(f"  ({lit(a)}, {lit(b)}, {lit(c)}, {lit(d)})" for a, b, c, d in TEAMS) +
  "\n) as t(tn, tt, cn, sn) join public.countries c on c.country_name = t.cn\non conflict (team_name) do nothing;\n")
A("insert into public.players (full_name, date_of_birth, country_id, batting_style, bowling_style, playing_role)\nselect p.fn, p.dob::date, c.country_id, p.bs, p.bw, p.pr from (values\n" +
  ",\n".join(f"  ({lit(p.name)}, {lit(p.dob.isoformat())}, {lit(CC_NAME[p.cc])}, {lit(p.bat)}, {lit(p.bowl)}, {lit(p.role)})" for p in players) +
  "\n) as p(fn, dob, cn, bs, bw, pr) join public.countries c on c.country_name = p.cn\non conflict (full_name, date_of_birth) do nothing;\n")

hist = []
for team, sq in squads.items():
    typ = TEAM_TYPE[team]
    start = {'International': '2021-01-01', 'Franchise': '2026-01-01', 'Domestic': '2025-06-01'}[typ]
    for p in sq: hist.append((p.name, team, start, None, typ))
# preserved history: a few franchise players previously at another franchise
fr = ['Mumbai Mariners', 'Chennai Chargers', 'Bengaluru Blaze', 'Delhi Dynamos']
for team in fr:
    for p in squads[team][-3:-1]:
        prev = rng.choice([t for t in fr if t != team])
        hist.append((p.name, prev, '2023-01-01', '2025-12-31', 'Franchise'))
A("insert into public.player_team_history (player_id, team_id, start_date, end_date, competition_type)\nselect p.player_id, t.team_id, h.sd::date, h.ed::date, h.ct from (values\n" +
  ",\n".join(f"  ({lit(a)}, {lit(b)}, {lit(c)}, {lit(d)}, {lit(e)})" for a, b, c, d, e in hist) +
  "\n) as h(pn, tn, sd, ed, ct) join public.players p on p.full_name = h.pn join public.teams t on t.team_name = h.tn\non conflict (player_id, team_id, start_date) do nothing;\n")

A("insert into public.tournaments (tournament_name, tournament_type, format_id, country_id, description)\nselect t.tn, t.tt, f.format_id, c.country_id, t.d from (values\n" +
  ",\n".join(f"  ({lit(a)}, {lit(b)}, {lit(c)}, {lit(d)}, {lit(i)})" for a, b, c, d, e, f_, g, h, i in TOURS) +
  "\n) as t(tn, tt, fn, cn, d) join public.cricket_formats f on f.format_name = t.fn left join public.countries c on c.country_name = t.cn\non conflict (tournament_name) do nothing;\n")
A("insert into public.tournament_seasons (tournament_id, season_name, start_date, end_date, status)\nselect t.tournament_id, s.sn, s.sd::date, s.ed::date, s.st from (values\n" +
  ",\n".join(f"  ({lit(a)}, {lit(e)}, {lit(g)}, {lit(h)}, {lit(f_)})" for a, b, c, d, e, f_, g, h, i in TOURS) +
  "\n) as s(tn, sn, sd, ed, st) join public.tournaments t on t.tournament_name = s.tn\non conflict (tournament_id, season_name) do nothing;\n")

def dexpr(d):
    if d == TODAY: return "to_char(current_date, 'YYYY-MM-DD')"
    if d == 'today+3': return "to_char(current_date + 3, 'YYYY-MM-DD')"
    return lit(d)
mrows = []
for k, tn, sn, mn, fm, d, st, ven, teams, tw, td, play in MATCHES:
    city = next(v[1] for v in VENUES if v[0] == ven)
    mrows.append(f"  ({lit(tn)}, {lit(sn)}, {lit(fm)}, {mn}, {dexpr(d)}, {lit('14:00' if fm!='ODI' else '09:30')}, {lit(st)}, {lit(ven)}, {lit(city)}, {lit(tw)}, {lit(td)})")
A("insert into public.matches (season_id, format_id, venue_id, match_number, match_date, start_time, status, toss_winner_team_id, toss_decision)\n"
  "select s.season_id, f.format_id, v.venue_id, x.mn, x.md::date, x.stt::time, x.status, tw.team_id, x.td from (values\n" + ",\n".join(mrows) +
  "\n) as x(tn, sn, fn, mn, md, stt, status, venue, city, tw, td)\n"
  "join public.tournaments t on t.tournament_name = x.tn\n"
  "join public.tournament_seasons s on s.tournament_id = t.tournament_id and s.season_name = x.sn\n"
  "join public.cricket_formats f on f.format_name = x.fn\n"
  "join public.venues v on v.venue_name = x.venue and v.city = x.city\n"
  "left join public.teams tw on tw.team_name = x.tw\non conflict (season_id, match_number) do nothing;\n")
mt = []
for k, tn, sn, mn, fm, d, st, ven, teams, tw, td, play in MATCHES:
    for o, t in enumerate(teams, 1): mt.append(f"  ({lit(tn)}, {lit(sn)}, {mn}, {lit(t)}, {o})")
KEYJOIN = ("join public.tournaments t on t.tournament_name = x.tn\n"
           "join public.tournament_seasons s on s.tournament_id = t.tournament_id and s.season_name = x.sn\n"
           "join public.matches m on m.season_id = s.season_id and m.match_number = x.mn\n")
A("insert into public.match_teams (match_id, team_id, innings_order)\nselect m.match_id, tm.team_id, x.ord from (values\n" + ",\n".join(mt) +
  "\n) as x(tn, sn, mn, team, ord)\n" + KEYJOIN + "join public.teams tm on tm.team_name = x.team\non conflict (match_id, team_id) do nothing;\n")

irows, drows, imap = [], [], []
for k, tn, sn, mn, fm, d, st, ven, teams, tw, td, play in MATCHES:
    if not play: continue
    first_bat = tw if td == 'bat' else next(t for t in teams if t != tw)
    second_bat = next(t for t in teams if t != first_bat)
    r1, tot1, wk1, lb1 = simulate(squads[first_bat], squads[second_bat], fm, aggr=rng.uniform(.9, 1.1))
    if play == 'partial':
        r2, tot2, wk2, lb2 = simulate(squads[second_bat], squads[first_bat], fm, target=tot1, stop_legal=70, aggr=1.0)
        assert lb2 >= 60 and wk2 < 10 and tot2 <= tot1, "regenerate: live match finished too early"
    else:
        r2, tot2, wk2, lb2 = simulate(squads[second_bat], squads[first_bat], fm, target=tot1, aggr=rng.uniform(.95, 1.12))
    for inn, (bt, bw, rows) in enumerate([(first_bat, second_bat, r1), (second_bat, first_bat, r2)], 1):
        irows.append(f"  ({lit(tn)}, {lit(sn)}, {mn}, {inn}, {lit(bt)}, {lit(bw)})")
        ik = f"{k}-{inn}"
        imap.append(f"  ({lit(ik)}, {lit(tn)}, {lit(sn)}, {mn}, {inn})")
        for r in rows:
            drows.append("(" + ",".join([lit(ik), str(r['seq']), str(r['ov']), str(r['bl']), lit(r['legal']), lit(r['s'].code), lit(r['n'].code),
                lit(r['b'].code), str(r['br']), str(r['er']), lit(r['et']), lit(r['bd']), lit(r['w']),
                lit(r['d'].code if r['d'] else None), lit(r['dt']), lit(r['f'].code if r['f'] else None)]) + ")")
    print(k, fm, first_bat, f"{tot1}/{wk1} ({lb1})", second_bat, f"{tot2}/{wk2} ({lb2})")

A("insert into public.innings (match_id, batting_team_id, bowling_team_id, innings_number)\nselect m.match_id, bt.team_id, bw.team_id, x.inn from (values\n" + ",\n".join(irows) +
  "\n) as x(tn, sn, mn, inn, bat, bowl)\n" + KEYJOIN +
  "join public.teams bt on bt.team_name = x.bat join public.teams bw on bw.team_name = x.bowl\non conflict (match_id, innings_number) do nothing;\n")

A("drop table if exists tmp_seed_code; drop table if exists tmp_seed_innings; drop table if exists tmp_seed_deliveries;")
A("create temp table tmp_seed_code as\nselect c.code, p.player_id from (values\n" + ",\n".join(f"  ({lit(p.code)}, {lit(p.name)})" for p in players) +
  "\n) as c(code, full_name) join public.players p on p.full_name = c.full_name;\n")
A("create temp table tmp_seed_innings as\nselect x.ik, i.innings_id from (values\n" + ",\n".join(imap) +
  "\n) as x(ik, tn, sn, mn, inn)\n" + KEYJOIN + "join public.innings i on i.match_id = m.match_id and i.innings_number = x.inn;\n")
A("create temp table tmp_seed_deliveries (ik text, seq int, ov int, bl int, lg boolean, s text, n text, b text, br int, er int, et text, bd boolean, w boolean, d text, dt text, f text);")
for i in range(0, len(drows), 400):
    A("insert into tmp_seed_deliveries values\n" + ",\n".join(drows[i:i+400]) + ";")
A("""
insert into public.deliveries (innings_id, sequence_no, over_number, ball_number, is_legal, striker_id, non_striker_id, bowler_id,
  batter_runs, extra_runs, extra_type, total_runs, is_boundary, is_wicket, dismissed_player_id, dismissal_type, fielder_id)
select mi.innings_id, d.seq, d.ov, d.bl, d.lg, s.player_id, n.player_id, b.player_id, d.br, d.er, d.et, d.br + d.er, d.bd, d.w,
       dd.player_id, d.dt, f.player_id
from tmp_seed_deliveries d
join tmp_seed_innings mi on mi.ik = d.ik
join tmp_seed_code s on s.code = d.s
join tmp_seed_code n on n.code = d.n
join tmp_seed_code b on b.code = d.b
left join tmp_seed_code dd on dd.code = d.d
left join tmp_seed_code f on f.code = d.f
where not exists (select 1 from public.deliveries x where x.innings_id = mi.innings_id);

-- rebuild innings totals, scorecards, statuses and automatic results from the ball-by-ball data
select public.recompute_innings(innings_id) from tmp_seed_innings;
""")

# community valuation campaigns (informational polls; no bids are seeded because bids need real user accounts)
def pn(code): return next(p.name for p in players if p.code == code)
camp = [(pn('IND01'), 'Valuation poll: rising top-order batter', 'What is this batter worth to a franchise? Share your estimate.', "interval '-2 days'", 100000, 5000000, 'Active'),
        (pn('AUS07'), 'Valuation poll: strike fast bowler', 'Community estimate for a leading pace bowler.', "interval '-1 days'", 100000, 4000000, 'Active'),
        (pn('ENG05'), 'Valuation poll: all-round match winner', 'Estimate the value of a genuine all-rounder.', "interval '1 day'", 150000, 6000000, 'Scheduled'),
        (pn('IND04'), 'Valuation poll: wicketkeeper-batter (closed)', 'A completed demonstration campaign.', "interval '-10 days'", 100000, 3000000, 'Closed')]
A("insert into public.auction_campaigns (player_id, campaign_title, description, start_time, end_time, minimum_valuation, maximum_valuation, status)\n"
  "select p.player_id, x.title, x.descr, now() + x.off, now() + x.off + interval '7 days', x.minv, x.maxv, x.status from (values\n" +
  ",\n".join(f"  ({lit(a)}, {lit(b)}, {lit(c)}, {d}, {e}, {f_}, {lit(g)})" for a, b, c, d, e, f_, g in camp) +
  "\n) as x(pname, title, descr, off, minv, maxv, status) join public.players p on p.full_name = x.pname\non conflict (player_id, campaign_title) do nothing;\n")
A("drop table if exists tmp_seed_code; drop table if exists tmp_seed_innings; drop table if exists tmp_seed_deliveries;")
A("select public.close_expired_campaigns();")
open('sample_data.sql', 'w').write("\n".join(out) + "\n")
print("players:", len(players), "delivery rows:", len(drows))
