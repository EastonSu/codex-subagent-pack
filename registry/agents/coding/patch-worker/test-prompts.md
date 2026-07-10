请显式 spawn csp_patch_worker 执行一个主线程已经限定范围的小 patch。主线程等待 subagent 返回后 review diff 和 tests_run，并由当前 Codex parent coordinator 做最终判断。
