import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { FolderList } from './FolderList'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { useNavigate } from 'react-router-dom'

export function FoldersPage() {
  const navigate = useNavigate()
  const { canWrite } = useServiceAccess()
  return <section className="section">
    <PageHeader title="文件夹" description="管理当前服务实例中的同步文件夹" actions={<Button disabled={!canWrite} onClick={() => navigate('/folders/new')}><Icon name="plus" />添加文件夹</Button>} />
    <FolderList />
  </section>
}
