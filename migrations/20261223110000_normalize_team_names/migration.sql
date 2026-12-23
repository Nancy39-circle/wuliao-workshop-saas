-- D21 补充：默认团队名含邮箱（"<email> 的团队"），上一轮 backfill 只规范化了
-- User.email/username，漏了 Team.name——/studio 团队栏与团队切换器仍显示混合大小写。
-- 当前所有团队均为自动创建的默认团队（无改名功能），整名 lower 安全。

UPDATE "Team" SET name = lower(name) WHERE name <> lower(name);
