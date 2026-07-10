请显式 spawn csp_test_writer，为一个已指定函数或 bug fix 补一条最小回归测试。要求 subagent 先识别现有测试风格，只写聚焦测试；主线程等待 subagent 返回后 review 测试范围、给出运行命令，并由当前 Codex parent coordinator 做最终判断。
