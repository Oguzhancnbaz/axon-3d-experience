import { useEffect, useRef, useState } from 'react'
import { soundEngine } from './engine/sound'
import './portal.css'

const tracks = ['Quantum','Orbit','Prism']

export default function Portal({audio,toggle,jump,motion}:{audio:boolean; toggle:()=>void; jump:(id:string)=>void; motion:boolean}) {
  const panel = useRef<HTMLElement>(null)
  const field = useRef<HTMLCanvasElement>(null)
  const [track,setTrack] = useState(0)
  const [visible,setVisible] = useState(true)
  function change(delta:number) {
    const next=(track+delta+tracks.length)%tracks.length
    if(!audio) toggle()
    soundEngine.tune(next)
    setTrack(next)
  }
  useEffect(()=>{
    const root=panel.current!, canvas=field.current!, ctx=canvas.getContext('2d')
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    let x=0,y=0,tx=0,ty=0,frame=0,progress=0
    const motes=Array.from({length:240},()=>({x:Math.random(),y:Math.random(),depth:Math.random(),phase:Math.random()*6.28}))
    function draw(time:number){
      frame=0
      const animate=motion&&!reduced.matches
      const t=animate?time/1000:0
      x+=(tx-x)*.055; y+=(ty-y)*.055
      const zoom=animate?1.045+progress*progress*1.65+Math.sin(t*.65)*.008:1
      root.style.setProperty('--pose',`translate3d(${animate?x*14:0}px,${animate?y*10:0}px,0) scale(${zoom})`)
      if(ctx){
        ctx.clearRect(0,0,canvas.width,canvas.height)
        ctx.fillStyle='#d2f6ff'
        for(const p of motes){
          const d=p.depth
          const px=(p.x-.5)*canvas.width*zoom+canvas.width/2+x*d*50+Math.sin(t*.35+p.phase)*10
          const py=(((p.y+1-t*d*.02)%1+1)%1-.5)*canvas.height*zoom+canvas.height/2+y*d*38
          ctx.globalAlpha=(.42+.36*Math.sin(p.phase+t*1.4))*d
          ctx.beginPath();ctx.arc(px,py,.35+d**6*1.6,0,Math.PI*2);ctx.fill()
        }
      }
      if(animate&&progress<1) frame=requestAnimationFrame(draw)
    }
    function scroll(){
      progress=Math.min(1,Math.max(0,window.scrollY/root.offsetHeight))
      root.style.opacity=String(Math.min(1,(1-progress)*1.85))
      setVisible(progress<.85)
      root.style.pointerEvents=progress<.85?'auto':'none'
      if(!frame&&progress<1) frame=requestAnimationFrame(draw)
    }
    function resize(){canvas.width=innerWidth;canvas.height=innerHeight;scroll()}
    function move(e:PointerEvent){tx=1-2*e.clientX/innerWidth;ty=1-2*e.clientY/innerHeight}
    resize()
    window.addEventListener('resize',resize)
    window.addEventListener('scroll',scroll)
    root.addEventListener('pointermove',move)
    reduced.addEventListener('change',scroll)
    return ()=>{
      cancelAnimationFrame(frame)
      window.removeEventListener('resize',resize)
      window.removeEventListener('scroll',scroll)
      root.removeEventListener('pointermove',move)
      reduced.removeEventListener('change',scroll)
    }
  },[motion])
  return <div id="hero" className="portal-space">
    <section ref={panel} className="portal font-mono-code" aria-label="Axon" inert={!visible}>
      <img src="/portal.webp" alt="" fetchPriority="high" draggable={false}/>
      <canvas ref={field} aria-hidden="true"/>
      <strong className="portal-brand font-display">axon</strong>
      <div className="portal-deck">
        <nav aria-label="Hızlı erişim">
          <button onClick={()=>jump('#mechanism')}>Keşfet</button>
          <button className="wave" onClick={toggle} aria-label={audio?'Sesi kapat':'Sesi aç'} aria-pressed={audio}>
            {Array.from({length:21},(_,i)=><i key={i} style={{height:2+Math.pow(Math.sin(i*Math.PI/10),2)*14,animationDelay:`-${i*.087}s`}}/>)}
          </button>
          <button onClick={()=>jump('#contact')}>Paylaş</button>
        </nav>
        <div className="tracks"><button aria-label="Önceki ses" onClick={()=>change(-1)}>{'<<'}</button><button onClick={toggle} aria-live="polite">{tracks[track]}</button><button aria-label="Sonraki ses" onClick={()=>change(1)}>{'>>'}</button></div>
      </div>
      <button className="portal-enter" onClick={()=>jump('#intro')}><span>Aşağı kaydır</span></button>
    </section>
  </div>
}
