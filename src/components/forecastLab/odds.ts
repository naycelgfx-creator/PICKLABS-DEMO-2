export type Pair={book:string;home:number;away:number}
export type Game={date:string;home:string;away:string;neutral:boolean;indoor:boolean;temp:number|null;pregame:boolean}
export function draft(csv:string,league:string,g:Game,q:Pair,side:'home'|'away',at:number){
 const lines=csv.trim().split(/\r?\n/)
 const team=g[side],other=side==='home'?'away':'home'
 if(!g.pregame||!(Date.parse(g.date)>Date.now())||!(Date.now()-at<180000)||!team||!g[other])throw Error('Refresh and select an upcoming game.')
 if(![team,g[other]].every(x=>!/[\r\n,]/.test(x)))throw Error('Enter team names manually.')
 const extended=lines[0].endsWith(',opponentName')
 if(lines.length>1&&lines[lines.length-1].split(',')[18]?.trim()==='?')throw Error('Remove the existing target first. Your data is unchanged.')
 if(lines.slice(1).some(line=>line.split(',').slice(1,4).join(',')!==[league,team,'moneyline'].join(',')))throw Error('History must match the league code, team and moneyline market.')
 const cells=[new Date(g.date).toISOString().slice(0,10),league,team,'moneyline',g.neutral?'neutral':side,g.indoor?'closed':'','','','',0,'','','',!g.indoor&&Number.isFinite(g.temp)?g.temp:'','','',q[side],q[other],'?']
 if(extended)cells.push(g[other])
 return [...lines,cells.join(',')].join('\n')
}
