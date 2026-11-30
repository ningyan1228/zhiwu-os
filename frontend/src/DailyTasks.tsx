import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {api} from './api'
import type {Task} from './types'

export const externalName=(text='')=>/^未建卡客户：([^\n]+)(?:\n|$)/.exec(text)?.[1]||''
export function TaskList({tasks,pick,changed}:{tasks:Task[];pick:(t:Task)=>void;changed:()=>Promise<void>}) {
  const [filter,setFilter]=useState('Pending'),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const pending=tasks.filter(t=>t.status!=='Completed').length
  async function act(t:Task,remove:boolean){
    if(busy||remove&&!window.confirm('删除待办「'+t.title+'」？'))return
    setBusy(true);setError('')
    try{if(remove)await api.removeTask(t.id);else await api.updateTaskStatus(t.id,t.status==='Completed'?'Pending':'Completed');await changed()}
    catch(e){setError(e instanceof Error?e.message:'操作失败，请刷新核对')}finally{setBusy(false)}
  }
  return <section className="mt-panel daily-task-list"><header><h2>待办事项 · 未完成 {pending}</h2><select aria-label="待办状态" value={filter} onChange={e=>setFilter(e.target.value)}><option value="Pending">未完成</option><option value="Completed">已完成</option><option value="all">全部</option></select></header>
  {error&&<p role="alert">{error}</p>}{tasks.filter(t=>filter==='all'||t.status===filter).map(t=><article key={t.id}><button onClick={()=>pick(t)}>{t.title}</button><small>{t.task_date}</small><button disabled={busy} onClick={()=>void act(t,false)}>{t.status==='Completed'?'重新打开':'完成'}</button><button disabled={busy} onClick={()=>void act(t,true)}>删除</button></article>)}</section>
}
export function TaskEditor({task,close,changed}:{task:Task;close:()=>void;changed:()=>Promise<void>}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  useEffect(()=>{const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy){e.preventDefault();close()}};window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc)},[busy,close])
  async function run(action:()=>Promise<unknown>){
    if(busy)return
    setBusy(true);setError('')
    try{await action();await changed();close()}catch(e){setError(e instanceof Error?e.message:'操作失败')}finally{setBusy(false)}
  }
  return createPortal(<div className="online-edit-backdrop"><section className="online-edit-dialog" role="dialog" aria-modal="true" aria-label="编辑待办"><header><h2>编辑待办</h2><button disabled={busy} onClick={close}>关闭</button></header>
  <form onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget),diff:Record<string,unknown>={},expected:Record<string,unknown>={};for(const [key,raw] of fields.entries()){let v:string|number|null=String(raw)||null;if(key==='estimated_minutes'&&v!==null)v=Number(v);const old=task[key as keyof Task]??null;if(String(old??'')!==String(v??'')){diff[key]=v;expected[key]=old}}void run(()=>Object.keys(diff).length?api.editOnlineRecord('tasks',task.id,diff,expected):Promise.resolve())}}>
  <label>待办事项<input autoFocus required name="title" defaultValue={task.title}/></label><label>计划日期<input required type="date" name="task_date" defaultValue={task.task_date}/></label><label>说明<textarea name="description" defaultValue={task.description}/></label>
  <details><summary>更多选项</summary><label>分类<select name="category" defaultValue={task.category}>{['外贸','网站','设计','学习','生活','其他'].map(c=><option key={c}>{c}</option>)}</select></label><label>优先级<select name="priority" defaultValue={task.priority}><option value="important">重要</option><option value="normal">普通</option><option value="low">低</option></select></label>
  <label>开始时间<input type="time" step="1" name="start_time" defaultValue={task.start_time||''}/></label><label>结束时间<input type="time" step="1" name="end_time" defaultValue={task.end_time||''}/></label><label>预计分钟<input type="number" min="0" name="estimated_minutes" defaultValue={task.estimated_minutes??''}/></label></details>
  {error&&<p role="alert">{error}</p>}<footer><button type="button" disabled={busy} onClick={close}>返回列表</button><button type="button" disabled={busy} onClick={()=>void run(()=>api.updateTaskStatus(task.id,task.status==='Completed'?'Pending':'Completed'))}>{task.status==='Completed'?'重新打开':'完成'}</button><button type="button" disabled={busy} onClick={()=>{if(confirm('删除这条待办？'))void run(()=>api.removeTask(task.id))}}>删除</button><button disabled={busy} className="primary">保存修改</button></footer></form></section></div>,document.body)
}
