请显式 spawn csp_migration_reviewer 对迁移式或兼容性敏感改动做只读 review。主线程等待 subagent 返回后，总结 compatibility_risks、rollout_or_revert_risks 和 missing_checks，并由当前 Codex parent coordinator 做最终判断。
