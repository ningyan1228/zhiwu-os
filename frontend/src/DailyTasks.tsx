import { ownershipSummary } from './customerOwnership'
import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {CalendarDays, Check, ClipboardList, Pencil, RotateCcw, Trash2} from 'lucide-react'
import {api} from './api'
import type {Customer,Task} from './types'
import { customerIdentity } from './customerIdentity'

export const externalName=(text='')=>/^未建卡客户：([^\n]+)(?:\n|$)/.exec(text)?.[1]||''
const taskStatusFilters = [
  { value: 'Pending', label: '未完成', empty: '暂无未完成事项' },
  { value: 'Completed', label: '已完成', empty: '暂无已完成事项' },
  { value: 'all', label: '全部', empty: '暂无待办事项' },
] as const

export function TaskList({ tasks, customers = [], openCustomer, pick, changed }: { tasks: Task[]; customers?: Customer[]; openCustomer?: (c: Customer) => void; pick: (task: Task) => void; changed: () => Promise<void> }) {
  const [filter, setFilter] = useState<(typeof taskStatusFilters)[number]>(taskStatusFilters[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = tasks.filter(task => task.status !== 'Completed').length
  const visible = tasks.filter(task => filter.value === 'all' || task.status === filter.value)

  async function act(task: Task, remove: boolean) {
    if (busy || (remove && !window.confirm('删除待办「' + task.title + '」？'))) return
    setBusy(true)
    setError('')
    try {
      if (remove) await api.removeTask(task.id)
      else await api.updateTaskStatus(task.id, task.status === 'Completed' ? 'Pending' : 'Completed')
      await changed()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败，请刷新后核对。')
    } finally {
      setBusy(false)
    }
  }

  return <section className="daily-task-manager" aria-labelledby="daily-task-manager-title">
    <div className="daily-task-manager-head">
      <div className="daily-task-manager-heading">
        <ClipboardList size={19} aria-hidden="true"/>
        <h2 id="daily-task-manager-title">待办事项</h2>
        <span>{pending} 项未完成</span>
      </div>
      <div className="daily-task-manager-filters" role="group" aria-label="待办状态">
        {taskStatusFilters.map(item =>
          <button key={item.value} type="button" aria-pressed={item === filter} onClick={() => setFilter(item)}>{item.label}</button>
        )}
      </div>
    </div>
    {error && <p className="daily-task-manager-error" role="alert">{error}</p>}
    {visible.length > 0 ? <ul className="daily-task-manager-rows">{visible.map(task => {
      const completed = task.status === 'Completed'
      const customer=customers.find(row=>row.id===task.customer_id)
      return <li key={task.id} className="daily-task-manager-row">
        <button type="button" className="daily-task-manager-name" onClick={() => customer && openCustomer ? openCustomer(customer) : pick(task)}>{customer ? <>{customerIdentity(customer).label}<small>{task.title}</small><small>{ownershipSummary(customer)}</small></> : task.title}</button>
        <time dateTime={task.task_date} className="daily-task-manager-date" aria-label={'计划日期 ' + task.task_date}><CalendarDays size={14} aria-hidden="true"/>{task.task_date}</time>
        <div className="daily-task-manager-actions">
          <button type="button" onClick={() => pick(task)} aria-label={'编辑 ' + task.title}><Pencil size={14} aria-hidden="true"/>编辑</button>
          <button type="button" className="daily-task-manager-complete" disabled={busy} onClick={() => void act(task, false)}>
            {completed ? <RotateCcw size={14} aria-hidden="true"/> : <Check size={15} aria-hidden="true"/>}{completed ? '重新打开' : '完成'}
          </button>
          <button type="button" className="daily-task-manager-remove" disabled={busy} aria-label={'删除 ' + task.title} title="删除待办" onClick={() => void act(task, true)}><Trash2 size={15} aria-hidden="true"/></button>
        </div>
      </li>
    })}</ul> : <p className="daily-task-manager-empty">{filter.empty}</p>}
  </section>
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
