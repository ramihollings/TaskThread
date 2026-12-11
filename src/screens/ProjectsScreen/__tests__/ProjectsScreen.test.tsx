import React from 'react';
import {Alert} from 'react-native';
import {
  act,
  fireEvent,
  render as baseRender,
  waitFor,
} from '../../../../jest/test-utils';
import {WorkspaceStore} from '../../../store/WorkspaceStore';
import {privacyStore} from '../../../store/PrivacyStore';
import {runInAction} from 'mobx';
import {ProjectsScreen} from '../ProjectsScreen';

jest.mock('../../../services/workspace/openWorkspaceChat', () => ({
  openWorkspaceChat: jest.fn(async () => {}),
}));

const makeStore = () => {
  let value: string | null = null;
  return new WorkspaceStore({
    read: async () => value,
    write: async next => {
      value = next;
    },
  });
};

const render = (ui: React.ReactElement) =>
  baseRender(ui, {withNavigation: true, withSafeArea: true});

describe('ProjectsScreen', () => {
  it('creates a project and a reviewed task with a strict due date', async () => {
    const store = makeStore();
    const screen = render(<ProjectsScreen store={store} />);
    await act(async () => {
      await store.load();
    });
    await waitFor(() => expect(screen.getByText('New project')).toBeTruthy());
    fireEvent.press(screen.getByText('New project'));
    fireEvent.changeText(screen.getByLabelText('Project name'), 'App launch');
    fireEvent.press(screen.getByText('Create project'));
    await waitFor(() => expect(store.projects).toHaveLength(1));
    fireEvent.press(screen.getByText('Add task'));
    fireEvent.changeText(
      screen.getByLabelText('Task title'),
      'Review store listing',
    );
    fireEvent.changeText(
      screen.getByLabelText('Due date (YYYY-MM-DD)'),
      '2027-02-30',
    );
    fireEvent.press(screen.getByText('Save task'));
    await waitFor(() =>
      expect(screen.getByText(/Enter a real date/)).toBeTruthy(),
    );
    expect(store.tasks).toHaveLength(0);
    fireEvent.changeText(
      screen.getByLabelText('Due date (YYYY-MM-DD)'),
      '2027-02-28',
    );
    fireEvent.press(screen.getByText('Save task'));
    await waitFor(() => expect(store.tasks).toHaveLength(1));
    expect(store.tasks[0]).toMatchObject({
      title: 'Review store listing',
      projectId: store.projects[0].id,
      status: 'todo',
    });
    expect(screen.getByText('Review store listing')).toBeTruthy();
  });

  it('opens exact sources and keeps tasks when deleting their project', async () => {
    runInAction(() => {
      privacyStore.hydrated = true;
      privacyStore.localOnly = false;
    });
    const store = makeStore();
    const project = await store.createProject({name: 'Planning'});
    const source = {
      kind: 'meeting' as const,
      id: 'meeting-a',
      title: 'Weekly review',
    };
    await store.linkResource(project.id, source);
    await store.addTask({title: 'Send recap', projectId: project.id, source});
    const onOpenResource = jest.fn();
    const screen = render(
      <ProjectsScreen
        store={store}
        route={{params: {projectId: project.id}}}
        onOpenResource={onOpenResource}
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Open Meeting: Weekly review')).toBeTruthy(),
    );
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Open Meeting: Weekly review'));
    });
    expect(onOpenResource).toHaveBeenCalledWith(
      expect.objectContaining(source),
    );
    const alert = jest.spyOn(Alert, 'alert');
    expect(screen.queryByText('Remove project')).toBeNull();
    fireEvent.press(screen.getByTestId('project-manage-share'));
    expect(screen.getByTestId('project-collaborator-input')).toBeTruthy();
    fireEvent.press(screen.getByText('Remove project'));
    const buttons = alert.mock.calls[0][2]!;
    await act(async () => {
      buttons.find(button => button.text === 'Remove project')?.onPress?.();
    });
    await waitFor(() => expect(store.projects).toHaveLength(0));
    expect(store.tasks[0]).toMatchObject({projectId: null, source});
    alert.mockRestore();
  });

  it('shows a damaged-storage error instead of presenting an empty successful workspace', async () => {
    const store = new WorkspaceStore({
      read: async () => '{broken',
      write: async () => {},
    });
    const screen = render(<ProjectsScreen store={store} />);
    await waitFor(() =>
      expect(screen.getByText(/Your files have been retained/)).toBeTruthy(),
    );
    expect(screen.queryByText('New project')).toBeNull();
    expect(screen.getByText('Retry loading projects')).toBeTruthy();
  });

  it('hides Firestore collaborator sharing when local-only and reveals it when Stay on this device is disabled', async () => {
    const store = makeStore();
    const project = await store.createProject({name: 'Private Notes'});
    runInAction(() => {
      privacyStore.hydrated = true;
      privacyStore.localOnly = true;
    });

    const screen = render(
      <ProjectsScreen
        store={store}
        route={{params: {projectId: project.id}}}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('project-manage-share')).toBeTruthy(),
    );
    fireEvent.press(screen.getByTestId('project-manage-share'));
    await waitFor(() => expect(screen.getByText('Edit project')).toBeTruthy());
    expect(screen.queryByText('Share project')).toBeNull();
    expect(screen.queryByTestId('project-collaborator-input')).toBeNull();
    expect(screen.queryByText(/Firebase Firestore/i)).toBeNull();

    act(() => {
      runInAction(() => {
        privacyStore.hydrated = true;
        privacyStore.localOnly = false;
      });
    });

    expect(screen.getByText('Share project')).toBeTruthy();
    expect(screen.getByTestId('project-collaborator-input')).toBeTruthy();
  });
});
