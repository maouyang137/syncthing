import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyScenario, currentFolder, getData, mutate, useAppStore } from '@/store/app'
import { pauseFolder, rescanFolder, simulateFirstSync } from './actions'

describe('新文件夹首次同步', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    applyScenario('S1')
    mutate((st) => {
      const folder = st.data.folders.find((f) => f.id === 'photos')!
      folder.state = 'starting'
      folder.progress = 0
    })
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('从启动中进入同步中，最终完成并记录日志', () => {
    simulateFirstSync('photos')
    expect(currentFolder('photos')?.state).toBe('starting')
    vi.advanceTimersByTime(1800)
    expect(currentFolder('photos')?.state).toBe('syncing')
    vi.advanceTimersByTime(4000)
    expect(currentFolder('photos')?.state).toBe('synced')
    expect(currentFolder('photos')?.progress).toBe(100)
    expect(getData().logs.some((entry) => entry.m.includes('完成首次同步'))).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('重复触发同一文件夹不会叠加同步进度', () => {
    simulateFirstSync('photos')
    simulateFirstSync('photos')
    vi.advanceTimersByTime(2300)
    expect(currentFolder('photos')?.progress).toBe(12.5)
    vi.advanceTimersByTime(10000)
    expect(currentFolder('photos')?.state).toBe('synced')
    expect(getData().logs.filter((entry) => entry.m.includes('完成首次同步'))).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('启动中暂停后不再开始同步', () => {
    simulateFirstSync('photos')
    pauseFolder('photos', true)
    vi.advanceTimersByTime(10000)
    expect(currentFolder('photos')?.state).toBe('paused')
    expect(currentFolder('photos')?.progress).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('同步中暂停后停止递增并清理定时器', () => {
    simulateFirstSync('photos')
    vi.advanceTimersByTime(2300)
    expect(currentFolder('photos')?.progress).toBe(12.5)
    pauseFolder('photos', true)
    vi.advanceTimersByTime(10000)
    expect(currentFolder('photos')?.state).toBe('paused')
    expect(currentFolder('photos')?.progress).toBe(12.5)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('删除同步中的文件夹后清理定时器', () => {
    simulateFirstSync('photos')
    vi.advanceTimersByTime(2300)
    mutate((st) => {
      st.data.folders = st.data.folders.filter((f) => f.id !== 'photos')
    })
    vi.advanceTimersByTime(10000)
    expect(currentFolder('photos')).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('切换场景后清理同步中的定时器', () => {
    simulateFirstSync('photos')
    vi.advanceTimersByTime(2300)
    applyScenario('S2')
    const progress = currentFolder('photos')?.progress
    vi.advanceTimersByTime(10000)
    expect(currentFolder('photos')?.progress).toBe(progress)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('删除后重建相同 ID 的文件夹使用自己的启动时间', () => {
    const replacement = structuredClone(currentFolder('photos')!)
    simulateFirstSync('photos')
    vi.advanceTimersByTime(1000)
    mutate((st) => {
      st.data.folders = st.data.folders.filter((f) => f.id !== 'photos')
    })
    mutate((st) => {
      st.data.folders.push(replacement)
    })
    simulateFirstSync('photos')
    vi.advanceTimersByTime(800)
    expect(currentFolder('photos')?.state).toBe('starting')
    vi.advanceTimersByTime(1000)
    expect(currentFolder('photos')?.state).toBe('syncing')
    expect(currentFolder('photos')?.progress).toBe(0)
    vi.advanceTimersByTime(4000)
    expect(currentFolder('photos')?.state).toBe('synced')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('扫描中暂停后不会被扫描完成回调覆盖状态', () => {
    rescanFolder('photos')
    pauseFolder('photos', true)
    vi.advanceTimersByTime(2000)
    expect(currentFolder('photos')?.paused).toBe(true)
    expect(currentFolder('photos')?.state).toBe('paused')
  })

  it('进度通知期间重置场景不会把旧完成日志写入新场景', () => {
    let reset = false
    const unsubscribe = useAppStore.subscribe(() => {
      if (!reset && currentFolder('photos')?.progress === 12.5) {
        reset = true
        applyScenario('S1')
      }
    })
    try {
      simulateFirstSync('photos')
      vi.advanceTimersByTime(2300)
      expect(reset).toBe(true)
      expect(getData().logs.some((entry) => entry.m.includes('完成首次同步'))).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      unsubscribe()
    }
  })

  it('重置为同一场景后，旧同步任务不再修改新数据', () => {
    simulateFirstSync('photos')
    applyScenario('S1')
    mutate((st) => {
      const folder = st.data.folders.find((f) => f.id === 'photos')!
      folder.state = 'starting'
      folder.progress = 0
    })
    vi.advanceTimersByTime(10000)
    expect(currentFolder('photos')?.state).toBe('starting')
    expect(currentFolder('photos')?.progress).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})
