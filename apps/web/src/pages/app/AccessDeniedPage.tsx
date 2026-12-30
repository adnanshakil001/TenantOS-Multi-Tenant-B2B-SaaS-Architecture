import { ShieldAlert } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import styled from 'styled-components';
import {
  PageHeader,
  PageKicker,
  PageSubtitle,
  PageTitle,
  Panel,
} from '../../components/ui/States';

const IconWrap = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-bottom: 16px;
  border-radius: 14px;
  background: var(--danger-bg);
  color: var(--danger);
`;

const Body = styled.p`
  margin: 0 0 18px;
  max-width: 56ch;
  color: var(--text-muted);
  font-size: 13.5px;
  line-height: 1.6;
`;

const Code = styled.code`
  padding: 2px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-muted);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 11.5px;
`;

const BackLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  height: 38px;
  padding: 0 15px;
  border-radius: 999px;
  background: var(--brand-primary);
  color: var(--brand-on-primary);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 140ms ease-out;

  &:hover {
    background: var(--brand-primary-hover);
  }
`;

interface AccessDeniedState {
  from?: string;
  permission?: string;
}

export function AccessDeniedPage() {
  const location = useLocation();
  const state = (location.state ?? null) as AccessDeniedState | null;
  const permission = state?.permission;
  const from = state?.from;

  return (
    <>
      <PageHeader>
        <div>
          <PageKicker>Restricted</PageKicker>
          <PageTitle>
            Access <em>denied</em>
          </PageTitle>
          <PageSubtitle>
            You don&rsquo;t have permission to open this page. If you think this is a mistake, ask
            a workspace admin to review your role.
          </PageSubtitle>
        </div>
      </PageHeader>

      <Panel>
        <IconWrap aria-hidden="true">
          <ShieldAlert size={20} />
        </IconWrap>
        <Body>
          {permission ? (
            <>
              This page needs the <Code>{permission}</Code> permission, which your assigned roles
              don&rsquo;t include.
            </>
          ) : (
            'Your assigned roles don’t include access to this page.'
          )}
          {from ? (
            <>
              {' '}
              You tried to open <Code>{from}</Code>.
            </>
          ) : null}
        </Body>
        <BackLink to="/">Back to overview</BackLink>
      </Panel>
    </>
  );
}
