-- M6 评审修复（D21）：User.email 统一小写存储。
-- 身份层 AuthIdentity 强制小写，但 User.email 曾按注册表单原样写入，出现混合大小写，
-- 导致按邮箱查人的逻辑（addTeamMember 邀请）匹配失败、展示邮箱与登录身份大小写不一致。
-- username 与 email 镜像存储的行同步小写（本应用 username 即邮箱派生）。
-- 假设：不存在仅大小写不同的两个邮箱账号（身份层防重保证），否则本迁移会因唯一索引失败并需人工处理。

UPDATE "User" SET email = lower(email) WHERE email <> lower(email);

UPDATE "User" SET username = lower(username) WHERE username <> lower(username) AND lower(username) = lower(email);
