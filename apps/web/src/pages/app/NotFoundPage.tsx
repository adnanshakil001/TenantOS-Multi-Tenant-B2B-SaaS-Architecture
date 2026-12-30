import { Link } from 'react-router-dom';
import styled from 'styled-components';
import {
  PageHeader,
  PageKicker,
  PageSubtitle,
  PageTitle,
  Panel,
} from '../../components/ui/States';

const Text = styled.p`
  margin: 0 0 18px;
  max-width: 54ch;
  color: var(--text-muted);
  font-size: 13.5px;
  line-height: 1.6;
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

export function NotFoundPage() {
  return (
    <>
      <PageHeader>
        <div>
          <PageKicker>Not found</PageKicker>
          <PageTitle>
            Page <em>not found</em>
          </PageTitle>
          <PageSubtitle>The address may be incorrect, or the page has moved.</PageSubtitle>
        </div>
      </PageHeader>
      <Panel>
        <Text>Check the workspace address and try again.</Text>
        <BackLink to="/">Back to overview</BackLink>
      </Panel>
    </>
  );
}
