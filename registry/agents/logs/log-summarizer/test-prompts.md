请显式 spawn csp_log_summarizer，总结一段模拟测试失败日志。主线程不要直接分析日志；主线程等待 subagent 返回 first_meaningful_error、likely_root_cause 和 confidence，并由当前 Codex parent coordinator 做最终判断。
