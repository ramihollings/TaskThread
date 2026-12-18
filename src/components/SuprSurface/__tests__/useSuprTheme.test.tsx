import React from 'react';
import {Text} from 'react-native';
import {render} from '@testing-library/react-native';
import {runInAction} from 'mobx';

import {useSuprTheme} from '../index';
import {ThreadPage} from '../../ThreadScaffold';
import {uiStore} from '../../../store/UIStore';
import {darkColors, lightColors} from '../../../theme/tokens/colors';

const Probe: React.FC<{mode?: 'dark' | 'light'}> = ({mode}) => {
  const t = useSuprTheme(mode);
  return (
    <Text testID="theme-probe">
      {`${t.mode}|${t.colors.background}|${t.colors.brand}|${t.colors.text}`}
    </Text>
  );
};

describe('shared mint and navy theme mapping', () => {
  const originalScheme = uiStore.colorScheme;

  afterEach(() => {
    runInAction(() => {
      uiStore.setColorScheme(originalScheme);
    });
  });

  it('maps useSuprTheme dark mode to navy background and mint accent', () => {
    const view = render(<Probe mode="dark" />);
    expect(view.getByTestId('theme-probe').props.children).toBe(
      `dark|${darkColors.background}|${darkColors.primary}|${darkColors.text}`,
    );
    expect(darkColors.background).toBe('#0C1017');
    expect(darkColors.primary).toBe('#80F0D1');
  });

  it('maps useSuprTheme light mode to daylight background and deep teal accent', () => {
    const view = render(<Probe mode="light" />);
    expect(view.getByTestId('theme-probe').props.children).toBe(
      `light|${lightColors.background}|${lightColors.primary}|${lightColors.text}`,
    );
    expect(lightColors.background).toBe('#F5F9F8');
    expect(lightColors.primary).toBe('#006B5D');
  });

  it('renders ThreadPage with the shared background in both modes', () => {
    runInAction(() => {
      uiStore.setColorScheme('dark');
    });
    const darkView = render(
      <ThreadPage testID="page" title="Tools">
        <Text>Body</Text>
      </ThreadPage>,
    );
    expect(darkView.getByTestId('page').props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({backgroundColor: '#0C1017'}),
      ]),
    );

    runInAction(() => {
      uiStore.setColorScheme('light');
    });
    const lightView = render(
      <ThreadPage testID="page" title="Tools">
        <Text>Body</Text>
      </ThreadPage>,
    );
    expect(lightView.getByTestId('page').props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({backgroundColor: '#F5F9F8'}),
      ]),
    );
  });
});
