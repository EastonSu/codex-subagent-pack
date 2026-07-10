请显式 spawn csp_reviewer 对当前小范围 diff 做只读 review。主线程等待 subagent 返回后，只总结 findings、severity、affected_files、confidence 和 suggested_parent_action，并由当前 Codex parent coordinator 做最终判断。
