# 行业情报与私有 Markdown 文档

实现项目为 `ningyan1228/zhiwu-os`，站点为 work.101921.xyz。

- 行业情报位于客户开发之后，保留 `#intelligence` 路由；客户库、国家客户图鉴、开发成果不读取附件。
- 文档支持上传 UTF-8 `.md`、粘贴、预览、替换和删除。文档页使用 `#intelligence/documents/<article UUID>/<document UUID>`，该地址只指向登录后的阅读界面，不是公开文件地址。
- 一条情报最多 20 份文档，单份 256 KiB，合计 JSON 1 MiB。最后一份删除后移除附件记录和列表标记。
- 存储沿用资料项目的 `bookmarks_notes` 和现有 owner RLS，独立 `object_type=industry-documents/v1`，`object_id` 为情报 UUID。内容为 `{schema,documents}` JSON；不进入 Git、构建产物、公开文件或客户数据。Peter/Member 沿用现有服务端账号绑定，不新增权限或账号映射。
- 列表只读取附件记录的 object_id，打开后才读正文。修改和删除匹配数据库 `updated_at`，冲突时保留编辑草稿，要求重新读取；新建冲突由唯一键拒绝。
- Markdown 使用 react-markdown 和 remark-gfm。禁用原始 HTML，链接仅允许 HTTP/HTTPS/mailto，外部图片不自动加载。标题、表格、编号列表和链接正常渲染。
- 新建情报仍为标题和正文；自动同步仍写原有情报记录。附件不参与采集、不改变定时任务、不改发送历史。
- 当前情报页面只有新建和编辑，没有删除情报入口。本次只增加附件删除，不新增情报删除行为。若以后添加情报删除，必须在删除前明确提示其附件，并处理同 owner/object_id 的附件记录，不能静默留下孤立附件。

验证：`node tests/industry-documents.test.mjs`、`pnpm run prepare:knowledge`、`pnpm run build`。生产数据接口另以临时记录验证匿名、其他账号隔离、读写删除和并发冲突，测试完成清理；不得把真实业务资料放入公开测试夹具。

首次样本文档按用户提供内容保存，原文件尾部包含截断标记，阅读标题注明原稿不完整。它仅供情报阅读，不导入客户库。
