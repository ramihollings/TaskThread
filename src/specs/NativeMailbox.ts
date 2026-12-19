import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export type MailItem = {
  id: string;
  title: string;
  sender: string;
  text: string;
  date: number;
  newsletter: boolean;
};

export interface Spec extends TurboModule {
  read(
    host: string,
    address: string,
    password: string,
  ): Promise<Array<MailItem>>;
  cancel(): void;
  compose(address: string, subject: string, body: string): Promise<boolean>;
}

export default TurboModuleRegistry.get<Spec>('Mailbox');
